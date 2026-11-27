-- Mock e-commerce (PRD ECO-1..3). A shop checkout creates an already-paid LOKTA order
-- (the shop collected the money), and a demo journey walks it from the seller towards the station.

create or replace function public.ecommerce_checkout(p_station uuid, p_size public.compartment_size, p_shop_name text,
                                                     p_items jsonb, p_package_ref text)
returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer']::public.user_role[]);
  v_order public.orders;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'invalid_items' using errcode = 'P0001';
  end if;

  -- same station checks and compartment reservation as an app order
  v_order := public.create_order(p_station, p_size, p_package_ref, null, null, 'ecommerce', p_shop_name, p_items);

  update public.orders set status = 'awaiting_dropoff', paid_at = now(), reserved_until = null
  where id = v_order.id returning * into v_order;

  insert into public.order_events (order_id, status, description, location, lat, lng)
  values (v_order.id, 'awaiting_dropoff', 'Paid at ' || coalesce(p_shop_name, 'the shop'), 'Gudang Penjual, BSD City', -6.3017, 106.6527);
  perform public._notify(v_uid, 'payment_success', 'Payment received',
                         'Order ' || v_order.code || ' from ' || coalesce(p_shop_name, 'the shop') || ' is being prepared',
                         jsonb_build_object('order_id', v_order.id));
  return v_order;
end;
$$;

create or replace function public.ecommerce_advance(p_order uuid) returns public.order_events
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer']::public.user_role[]);
  v_order public.orders;
  v_station public.stations;
  v_done int;
  v_label text;
  v_lat double precision;
  v_lng double precision;
  v_event public.order_events;
begin
  -- the row lock makes rapid double clicks add one step each, in order
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.customer_id <> v_uid then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if v_order.source <> 'ecommerce' or v_order.status not in ('awaiting_dropoff', 'in_transit') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;
  select * into v_station from public.stations where id = v_order.station_id;

  -- the seller waypoint is the first; three journey steps follow it
  select count(*) into v_done from public.order_events where order_id = p_order and lat is not null;
  case v_done
    when 1 then v_label := 'Pusat Sortir, Tangerang'; v_lat := -6.2265; v_lng := 106.6630;
    when 2 then v_label := 'Transit Hub, Jakarta Selatan'; v_lat := -6.2615; v_lng := 106.8106;
    when 3 then
      v_label := 'Menuju ' || v_station.name;
      v_lat := -6.2615 + 0.7 * (v_station.lat - -6.2615);
      v_lng := 106.8106 + 0.7 * (v_station.lng - 106.8106);
    else raise exception 'journey_complete' using errcode = 'P0001';
  end case;

  if v_order.status = 'awaiting_dropoff' then
    update public.orders set status = 'in_transit' where id = p_order;
    perform public._notify(v_uid, 'in_transit', 'Your package is on the way',
                           'Order ' || v_order.code || ' left the seller', jsonb_build_object('order_id', p_order));
  end if;

  insert into public.order_events (order_id, status, description, location, lat, lng)
  values (p_order, 'in_transit', 'In transit', v_label, v_lat, v_lng)
  returning * into v_event;
  return v_event;
end;
$$;

revoke execute on function public.ecommerce_checkout(uuid, public.compartment_size, text, jsonb, text),
  public.ecommerce_advance(uuid) from public, anon;
grant execute on function public.ecommerce_checkout(uuid, public.compartment_size, text, jsonb, text),
  public.ecommerce_advance(uuid) to authenticated;
