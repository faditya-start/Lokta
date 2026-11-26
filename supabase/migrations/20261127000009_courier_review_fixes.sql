-- Plan 4a review fixes.
-- courier_report_problem: refuse while the door is open or the parcel is inside, and cancel a
-- pending unlock of the compartment it leaves. request_unlock: use the order's compartment as
-- read under the row lock (a report may move it meanwhile) and never open one in maintenance.

create or replace function public.courier_report_problem(p_order uuid, p_kind text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['courier']::public.user_role[]);
  v_order public.orders;
  v_old public.compartments;
  v_new public.compartments;
  v_size public.compartment_size;
begin
  if p_kind not in ('compartment_broken', 'parcel_too_big') then
    raise exception 'invalid_kind' using errcode = 'P0001';
  end if;

  select * into v_order from public.orders where id = p_order for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_order.courier_id is not null and v_order.courier_id <> v_uid then
    raise exception 'order_taken' using errcode = 'P0001';
  end if;
  if v_order.status not in ('awaiting_dropoff', 'in_transit') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;

  select * into v_old from public.compartments where id = v_order.compartment_id for update;
  -- the parcel is (or may be) inside: moving the order now would orphan it in this compartment
  if v_old.door_state = 'open' or v_old.has_parcel then
    raise exception 'door_open' using errcode = 'P0001';
  end if;

  -- broken: same size elsewhere; too big: the next size up
  if p_kind = 'compartment_broken' then
    v_size := v_order.size;
  else
    v_size := case v_order.size when 'S' then 'M' when 'M' then 'L' else null end;
  end if;

  if v_size is not null then
    select * into v_new from public.compartments
    where station_id = v_order.station_id and size = v_size and status = 'available' and id <> v_old.id
    order by number
    for update skip locked
    limit 1;
  end if;

  insert into public.anomalies (station_id, compartment_id, type, severity, note)
  values (v_order.station_id, v_old.id, p_kind::public.anomaly_type,
          case when p_kind = 'compartment_broken' then 'medium' else 'low' end::public.severity,
          coalesce(p_note, 'Reported by courier for order ' || v_order.code));
  if p_kind = 'compartment_broken' then
    update public.compartments set status = 'maintenance' where id = v_old.id;
  end if;

  -- claim the order for this courier while handling it
  update public.orders set courier_id = v_uid where id = v_order.id and courier_id is null;

  if v_new.id is null then
    return jsonb_build_object('status', 'no_replacement');
  end if;

  if p_kind = 'parcel_too_big' then
    update public.compartments set status = 'available' where id = v_old.id;
  end if;
  update public.compartments set status = 'reserved' where id = v_new.id;
  update public.orders set compartment_id = v_new.id, size = v_new.size where id = v_order.id;
  -- an unlock still queued for the old compartment must not open a door that belongs to nobody
  update public.unlock_commands set status = 'failed'
  where order_id = v_order.id and compartment_id = v_old.id and status = 'pending';
  insert into public.order_events (order_id, status, description)
  values (v_order.id, v_order.status, 'Locker changed to #' || v_new.number);

  return jsonb_build_object('status', 'moved', 'compartment_number', v_new.number, 'size', v_new.size,
                            'previous_number', v_old.number);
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

  -- re-read under the lock: a courier report may have moved the reservation meanwhile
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

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd,
                            'compartment_number', v_comp_no, 'order_id', v_order_id);
end;
$$;
