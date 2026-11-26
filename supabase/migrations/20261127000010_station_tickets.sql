-- Station tickets (PRD KUR-3: scan once, drop several).
-- A kiosk code lives 30 s (+5 s grace), shorter than a multi-parcel drop-off. A courier's first
-- successful open with a live code returns a ticket bound to that courier and station for
-- 10 minutes; later opens there may send the ticket instead of a fresh code. Using a ticket never
-- renews it, so presence is proven at most 10 minutes back, and it only reaches parcels this
-- courier could already open at that station. Customers stay on the live code only.

create table public.station_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  station_id uuid not null references public.stations (id) on delete cascade,
  ticket_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index station_tickets_user_idx on public.station_tickets (user_id, station_id);

-- only SECURITY DEFINER functions touch tickets
alter table public.station_tickets enable row level security;
revoke all on public.station_tickets from anon, authenticated;

drop function public.request_unlock(uuid, text, uuid);

create function public.request_unlock(p_station uuid, p_code text, p_order uuid default null, p_ticket text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := public._require_role(array['customer', 'courier']::public.user_role[]);
  v_role public.user_role := public.auth_role();
  v_st public.stations;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_code_ok boolean;
  v_ticket_ok boolean := false;
  v_ticket text;
  v_ticket_expires timestamptz;
  v_candidates jsonb;
  v_count int;
  v_order_id uuid;
  v_comp_id uuid;
  v_comp_no int;
  v_cmd uuid;
begin
  select * into v_st from public.stations where id = p_station;
  if not found then raise exception 'station_not_found' using errcode = 'P0001'; end if;

  v_code_ok := v_code <> '' and (
    coalesce(v_st.nonce_expires_at >= now() and v_code in (upper(v_st.current_nonce), v_st.current_short_code), false)
    or coalesce(v_st.prev_nonce_expires_at >= now() and v_code in (upper(v_st.prev_nonce), v_st.prev_short_code), false)
  );
  if not v_code_ok and v_role = 'courier' and coalesce(trim(p_ticket), '') <> '' then
    v_ticket_ok := exists (
      select 1 from public.station_tickets
      where ticket_hash = encode(digest(trim(p_ticket), 'sha256'), 'hex')
        and user_id = v_uid and station_id = p_station and expires_at > now()
    );
  end if;
  if not (v_code_ok or v_ticket_ok) then
    raise exception 'qr_expired' using errcode = 'P0001';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'code', o.code, 'compartment_id', o.compartment_id,
           'compartment_number', c.number, 'size', o.size) order by c.number), '[]')
  into v_candidates
  from public.orders o join public.compartments c on c.id = o.compartment_id
  where o.station_id = p_station
    and (p_order is null or o.id = p_order)
    and (
      (v_role = 'customer' and o.customer_id = v_uid and o.status in ('ready_for_pickup', 'overdue'))
      or (v_role = 'courier' and o.status in ('awaiting_dropoff', 'in_transit')
          and (o.courier_id = v_uid or o.courier_id is null))
    );

  v_count := jsonb_array_length(v_candidates);
  if v_count = 0 then raise exception 'no_eligible_order' using errcode = 'P0001'; end if;

  if v_count > 1 then
    return jsonb_build_object('status', 'choose_order', 'orders',
      (select jsonb_agg(e - 'compartment_id') from jsonb_array_elements(v_candidates) e));
  end if;

  v_order_id := (v_candidates -> 0 ->> 'id')::uuid;

  -- re-check under a row lock: another courier may have claimed it, or its status changed
  perform 1 from public.orders o
  where o.id = v_order_id
    and (
      (v_role = 'customer' and o.status in ('ready_for_pickup', 'overdue'))
      or (v_role = 'courier' and o.status in ('awaiting_dropoff', 'in_transit')
          and (o.courier_id = v_uid or o.courier_id is null))
    )
  for update;
  if not found then raise exception 'no_eligible_order' using errcode = 'P0001'; end if;

  -- read under the lock: a courier report may have moved the reservation meanwhile
  select o.compartment_id, c.number into v_comp_id, v_comp_no
  from public.orders o join public.compartments c on c.id = o.compartment_id
  where o.id = v_order_id;
  -- a compartment taken out of service is never opened (broken, awaiting the operator)
  if (select status from public.compartments where id = v_comp_id) = 'maintenance' then
    raise exception 'compartment_unavailable' using errcode = 'P0001';
  end if;

  -- customers may only open within the access window (checked live, not via the cron)
  if v_role = 'customer' and (public.overdue_due((select o from public.orders o where o.id = v_order_id)) ->> 'overdue')::boolean then
    raise exception 'overdue_fee_unpaid' using errcode = 'P0001';
  end if;

  if v_role = 'courier' then
    update public.orders set courier_id = v_uid where id = v_order_id and courier_id is null;
  end if;

  insert into public.unlock_commands (station_id, compartment_id, order_id, actor_id, purpose)
  values (p_station, v_comp_id, v_order_id, v_uid,
          case when v_role = 'courier' then 'dropoff' else 'pickup' end)
  returning id into v_cmd;

  -- a live code proves the courier is at the kiosk now: hand out a ticket for the next parcels
  if v_role = 'courier' and v_code_ok then
    delete from public.station_tickets where user_id = v_uid and expires_at <= now();
    v_ticket := 'st_' || replace(translate(encode(gen_random_bytes(24), 'base64'), '+/', '-_'), '=', '');
    v_ticket_expires := now() + interval '10 minutes';
    insert into public.station_tickets (user_id, station_id, ticket_hash, expires_at)
    values (v_uid, p_station, encode(digest(v_ticket, 'sha256'), 'hex'), v_ticket_expires);
  end if;

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd,
                            'compartment_number', v_comp_no, 'order_id', v_order_id)
         || case when v_ticket is null then '{}'::jsonb
                 else jsonb_build_object('ticket', v_ticket, 'ticket_expires_at', v_ticket_expires) end;
end;
$$;

revoke execute on function public.request_unlock(uuid, text, uuid, text) from public, anon;
grant execute on function public.request_unlock(uuid, text, uuid, text) to authenticated;
