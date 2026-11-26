-- Live access window + overdue blocking (PRD §6.3a)

alter table public.orders
  add column access_version int not null default 1,
  add column overdue_paid_until timestamptz;

-- End of the period in which the customer may open the compartment: free storage,
-- extended by any overdue fee already paid. NULL until the parcel is in the locker.
create or replace function public.access_window_end(o public.orders) returns timestamptz
language sql stable security definer set search_path = public as $$
  select case when o.ready_at is null then null else
    greatest(o.ready_at + make_interval(hours => (select free_storage_hours from public.app_config)),
             o.overdue_paid_until)
  end
$$;

create or replace function public.overdue_due(o public.orders) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_end timestamptz := public.access_window_end(o);
  v_cfg public.app_config;
  v_blocks int := 0;
begin
  select * into v_cfg from public.app_config;
  if v_end is not null and now() > v_end then
    v_blocks := ceil(extract(epoch from now() - v_end) / (v_cfg.overdue_block_hours * 3600.0))::int;
  end if;
  return jsonb_build_object(
    'window_end', v_end,
    'overdue', v_blocks > 0,
    'blocks_due', v_blocks,
    'amount_due', v_blocks * v_cfg.overdue_fee
  );
end;
$$;

create or replace function public.order_access_state(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order;
  if not found or v_order.customer_id is distinct from auth.uid() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  return public.overdue_due(v_order)
    || jsonb_build_object('status', v_order.status, 'access_version', v_order.access_version);
end;
$$;

-- cron: overdue means "past the access window", which paying extends
create or replace function public.mark_overdue_orders() returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  with od as (
    update public.orders o set status = 'overdue'
    where o.status = 'ready_for_pickup' and now() > public.access_window_end(o)
    returning o.id, o.customer_id, o.code
  ), ev as (
    insert into public.order_events (order_id, status, description)
    select id, 'overdue', 'Free storage period has ended' from od
  ), nt as (
    insert into public.notifications (user_id, type, title, body, data)
    select customer_id, 'storage_overdue', 'Please pick up your package',
           'Order ' || code || ' has passed the free storage period. Pay the storage fee to get a new QR code.',
           jsonb_build_object('order_id', id)
    from od
  )
  select count(*) into v_count from od;
  return v_count;
end;
$$;

create or replace function public.request_unlock(p_station uuid, p_code text, p_order uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer', 'courier']::public.user_role[]);
  v_role public.user_role := public.auth_role();
  v_st public.stations;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_candidates jsonb;
  v_count int;
  v_order_id uuid;
  v_comp_id uuid;
  v_comp_no int;
  v_cmd uuid;
begin
  select * into v_st from public.stations where id = p_station;
  if not found then raise exception 'station_not_found' using errcode = 'P0001'; end if;

  if v_code = '' or not (
    coalesce(v_st.nonce_expires_at >= now() and v_code in (upper(v_st.current_nonce), v_st.current_short_code), false)
    or coalesce(v_st.prev_nonce_expires_at >= now() and v_code in (upper(v_st.prev_nonce), v_st.prev_short_code), false)
  ) then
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
  v_comp_id := (v_candidates -> 0 ->> 'compartment_id')::uuid;
  v_comp_no := (v_candidates -> 0 ->> 'compartment_number')::int;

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

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd,
                            'compartment_number', v_comp_no, 'order_id', v_order_id);
end;
$$;

revoke execute on function public.access_window_end(public.orders), public.overdue_due(public.orders)
  from public, anon, authenticated;
revoke execute on function public.order_access_state(uuid) from public, anon;
grant execute on function public.order_access_state(uuid) to authenticated;
