-- Courier reports a compartment problem (PRD KUR-4): move the reservation to another compartment.
-- Never raises when there is no replacement, so the anomaly (and a broken compartment's
-- maintenance status) is still saved for the operator — same pattern as verify_pin.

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
  insert into public.order_events (order_id, status, description)
  values (v_order.id, v_order.status, 'Locker changed to #' || v_new.number);

  return jsonb_build_object('status', 'moved', 'compartment_number', v_new.number, 'size', v_new.size,
                            'previous_number', v_old.number);
end;
$$;

revoke execute on function public.courier_report_problem(uuid, text, text) from public, anon;
grant execute on function public.courier_report_problem(uuid, text, text) to authenticated;
