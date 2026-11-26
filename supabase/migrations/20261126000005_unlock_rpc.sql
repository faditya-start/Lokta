-- QR unlock flow & device events (PRD §6.3, §8.1)

-- ---------- device side ----------
create or replace function public._require_device() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v_station uuid := public.current_station();
begin
  if v_station is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  return v_station;
end;
$$;

create or replace function public.device_rotate_nonce() returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_station uuid := public._require_device();
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_nonce text := encode(gen_random_bytes(8), 'hex');
  v_code text := '';
  v_bytes bytea := gen_random_bytes(6);
  v_expires timestamptz := now() + interval '30 seconds';
  i int;
begin
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1);
  end loop;

  update public.stations set
    prev_nonce = current_nonce,
    prev_short_code = current_short_code,
    prev_nonce_expires_at = nonce_expires_at + interval '5 seconds',
    current_nonce = v_nonce,
    current_short_code = v_code,
    nonce_expires_at = v_expires
  where id = v_station;

  return jsonb_build_object('nonce', v_nonce, 'short_code', v_code, 'expires_at', v_expires);
end;
$$;

create or replace function public.device_heartbeat(p_battery int, p_solar_watt int) returns void
language plpgsql security definer set search_path = public as $$
declare v_station uuid := public._require_device();
begin
  update public.stations
  set is_online = true, last_heartbeat_at = now(), battery_pct = p_battery, solar_watt = p_solar_watt
  where id = v_station;
end;
$$;

create or replace function public.device_report(p_compartment uuid, p_type text, p_payload jsonb default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_station uuid := public._require_device();
  v_comp public.compartments;
  v_order public.orders;
  v_station_name text;
begin
  select * into v_comp from public.compartments where id = p_compartment and station_id = v_station for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;

  insert into public.compartment_events (compartment_id, type, payload) values (p_compartment, p_type, coalesce(p_payload, '{}'));

  case p_type
    when 'door_open' then
      update public.compartments set door_state = 'open' where id = p_compartment;
      update public.unlock_commands set status = 'executed', executed_at = now()
      where id = (select id from public.unlock_commands
                  where compartment_id = p_compartment and status = 'pending'
                  order by created_at desc limit 1);
    when 'parcel_in' then
      update public.compartments set has_parcel = true where id = p_compartment;
    when 'parcel_out' then
      update public.compartments set has_parcel = false where id = p_compartment;
    when 'temp' then
      update public.compartments set temperature_c = (p_payload ->> 'celsius')::numeric where id = p_compartment;
    when 'door_close' then
      update public.compartments set door_state = 'locked' where id = p_compartment returning * into v_comp;

      select * into v_order from public.orders
      where compartment_id = p_compartment
        and status in ('awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue')
      order by created_at desc limit 1
      for update;

      if found then
        select name into v_station_name from public.stations where id = v_station;

        if v_order.status in ('awaiting_dropoff', 'in_transit') and v_comp.has_parcel then
          update public.orders set status = 'ready_for_pickup', ready_at = now() where id = v_order.id;
          update public.compartments set status = 'occupied' where id = p_compartment;
          insert into public.order_events (order_id, status, description, location)
          values (v_order.id, 'ready_for_pickup', 'Package placed in locker #' || v_comp.number, v_station_name);
          perform public._notify(v_order.customer_id, 'ready_for_pickup', 'Your package is ready for pickup!',
                                 'Locker #' || v_comp.number || ' at ' || v_station_name,
                                 jsonb_build_object('order_id', v_order.id));

        elsif v_order.status in ('ready_for_pickup', 'overdue') and not v_comp.has_parcel then
          update public.orders set status = 'completed', picked_up_at = now() where id = v_order.id;
          update public.compartments set status = 'available' where id = p_compartment;
          insert into public.order_events (order_id, status, description, location) values
            (v_order.id, 'picked_up', 'Package picked up from locker #' || v_comp.number, v_station_name),
            (v_order.id, 'completed', 'Order completed', v_station_name);
          perform public._notify(v_order.customer_id, 'picked_up', 'Package picked up',
                                 'Order ' || v_order.code || ' has been collected. Thank you!',
                                 jsonb_build_object('order_id', v_order.id));
        end if;
      end if;
    else
      raise exception 'invalid_event' using errcode = 'P0001';
  end case;
end;
$$;

-- ---------- user side ----------
create or replace function public.request_unlock(p_station uuid, p_code text, p_order uuid default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer', 'courier']::public.user_role[]);
  v_role public.user_role := public.auth_role();
  v_st public.stations;
  v_code text := upper(trim(coalesce(p_code, '')));
  v_order record;
  v_candidates jsonb;
  v_count int;
  v_cmd uuid;
begin
  select * into v_st from public.stations where id = p_station;
  if not found then raise exception 'station_not_found' using errcode = 'P0001'; end if;

  if not (
    (v_st.nonce_expires_at >= now() and v_code in (upper(v_st.current_nonce), v_st.current_short_code))
    or (v_st.prev_nonce_expires_at >= now() and v_code in (upper(v_st.prev_nonce), v_st.prev_short_code))
  ) then
    raise exception 'qr_expired' using errcode = 'P0001';
  end if;

  -- eligible orders at this station for this actor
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

  select (v_candidates -> 0 ->> 'id')::uuid as id,
         (v_candidates -> 0 ->> 'compartment_id')::uuid as compartment_id,
         (v_candidates -> 0 ->> 'compartment_number')::int as compartment_number
  into v_order;

  if v_role = 'courier' then
    update public.orders set courier_id = v_uid where id = v_order.id and courier_id is null;
  end if;

  insert into public.unlock_commands (station_id, compartment_id, order_id, actor_id, purpose)
  values (p_station, v_order.compartment_id, v_order.id, v_uid,
          case when v_role = 'courier' then 'dropoff' else 'pickup' end)
  returning id into v_cmd;

  return jsonb_build_object('status', 'unlocking', 'command_id', v_cmd,
                            'compartment_number', v_order.compartment_number, 'order_id', v_order.id);
end;
$$;

create or replace function public.admin_unlock(p_compartment uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_comp public.compartments;
  v_cmd uuid;
begin
  if p_reason is null or length(trim(p_reason)) = 0 then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  select * into v_comp from public.compartments where id = p_compartment;
  if not found then raise exception 'compartment_not_found' using errcode = 'P0001'; end if;

  insert into public.unlock_commands (station_id, compartment_id, actor_id, purpose, reason)
  values (v_comp.station_id, p_compartment, v_uid, 'admin', p_reason)
  returning id into v_cmd;
  insert into public.audit_logs (actor_id, action, target, reason)
  values (v_uid, 'admin_unlock', p_compartment::text, p_reason);
  return v_cmd;
end;
$$;

-- ---------- cron jobs ----------
create or replace function public.mark_offline_stations() returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  with gone as (
    update public.stations set is_online = false
    where is_online and (last_heartbeat_at is null or last_heartbeat_at < now() - interval '45 seconds')
    returning id
  ), an as (
    insert into public.anomalies (station_id, type, severity, note)
    select id, 'offline', 'high', 'No heartbeat for more than 45 seconds' from gone
  )
  select count(*) into v_count from gone;
  return v_count;
end;
$$;

create or replace function public.mark_overdue_orders() returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  with od as (
    update public.orders set status = 'overdue'
    where status = 'ready_for_pickup'
      and ready_at < now() - make_interval(hours => (select free_storage_hours from public.app_config))
    returning id, customer_id, code
  ), ev as (
    insert into public.order_events (order_id, status, description)
    select id, 'overdue', 'Free storage period has ended' from od
  ), nt as (
    insert into public.notifications (user_id, type, title, body, data)
    select customer_id, 'storage_overdue', 'Please pick up your package',
           'Order ' || code || ' has passed the free storage period.', jsonb_build_object('order_id', id)
    from od
  )
  select count(*) into v_count from od;
  return v_count;
end;
$$;

revoke execute on function public._require_device(), public.mark_offline_stations(), public.mark_overdue_orders()
  from public, anon, authenticated;
revoke execute on function public.device_rotate_nonce(), public.device_heartbeat(int, int),
  public.device_report(uuid, text, jsonb), public.request_unlock(uuid, text, uuid), public.admin_unlock(uuid, text)
  from public, anon;
grant execute on function public.device_rotate_nonce(), public.device_heartbeat(int, int),
  public.device_report(uuid, text, jsonb), public.request_unlock(uuid, text, uuid), public.admin_unlock(uuid, text)
  to authenticated;

select cron.schedule('mark-offline-stations', '* * * * *', 'select public.mark_offline_stations()');
select cron.schedule('mark-overdue-orders', '*/10 * * * *', 'select public.mark_overdue_orders()');
