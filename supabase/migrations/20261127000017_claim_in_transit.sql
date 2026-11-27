-- A shop parcel reaches in_transit through the simulated journey with no courier. courier_pickup
-- now also claims such an unclaimed in-transit parcel (status unchanged), so the courier carries it
-- and their position is shared for live tracking. A parcel someone holds stays refused.

create or replace function public.courier_pickup(p_order uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['courier']::public.user_role[]);
  v_order public.orders;
  v_station text;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_order.courier_id is not null and v_order.courier_id <> v_uid then
    raise exception 'order_taken' using errcode = 'P0001';
  end if;

  if v_order.status = 'in_transit' and v_order.courier_id is null then
    -- already on its way (shop journey): this courier takes it over from the hub
    update public.orders set courier_id = v_uid where id = v_order.id returning * into v_order;
    insert into public.order_events (order_id, status, description) values (v_order.id, 'in_transit', 'Picked up by courier');
    return v_order;
  end if;
  if v_order.status <> 'awaiting_dropoff' then raise exception 'invalid_status' using errcode = 'P0001'; end if;

  update public.orders set courier_id = v_uid, status = 'in_transit' where id = v_order.id returning * into v_order;
  select name into v_station from public.stations where id = v_order.station_id;
  insert into public.order_events (order_id, status, description) values (v_order.id, 'in_transit', 'Picked up by courier');
  perform public._notify(v_order.customer_id, 'in_transit', 'Your package is on the way',
                         'Order ' || v_order.code || ' is heading to ' || v_station,
                         jsonb_build_object('order_id', v_order.id));
  return v_order;
end;
$$;
