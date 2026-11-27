-- Live tracking (PRD TRK-3, KUR-5). One latest position per courier, no trail kept.
-- Customers read it only through order_tracking, for their own in-transit order, while fresh.

create table public.courier_locations (
  courier_id uuid primary key references public.profiles on delete cascade,
  lat double precision not null,
  lng double precision not null,
  accuracy_m numeric,
  updated_at timestamptz not null default now()
);
alter table public.courier_locations enable row level security;
revoke all on public.courier_locations from anon, authenticated;

create or replace function public.courier_update_location(p_lat double precision, p_lng double precision,
                                                          p_accuracy numeric default null)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['courier']::public.user_role[]);
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location' using errcode = 'P0001';
  end if;
  insert into public.courier_locations (courier_id, lat, lng, accuracy_m, updated_at)
  values (v_uid, p_lat, p_lng, p_accuracy, now())
  on conflict (courier_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy_m = excluded.accuracy_m, updated_at = excluded.updated_at;
end;
$$;

create or replace function public.order_tracking(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['customer', 'admin']::public.user_role[]);
  v_order public.orders;
  v_station public.stations;
  v_courier jsonb;
  v_compartment jsonb;
begin
  select * into v_order from public.orders where id = p_order;
  if not found or (public.auth_role() = 'customer' and v_order.customer_id <> v_uid) then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  select * into v_station from public.stations where id = v_order.station_id;

  -- the courier's position is shown only while they carry this parcel, and only if fresh
  if v_order.status = 'in_transit' and v_order.courier_id is not null then
    select jsonb_build_object('lat', l.lat, 'lng', l.lng, 'updated_at', l.updated_at) into v_courier
    from public.courier_locations l
    where l.courier_id = v_order.courier_id and l.updated_at >= now() - interval '10 minutes';
  end if;

  if v_order.status in ('ready_for_pickup', 'overdue') then
    select jsonb_build_object('number', c.number, 'temperature_c', c.temperature_c) into v_compartment
    from public.compartments c where c.id = v_order.compartment_id;
  end if;

  return jsonb_build_object(
    'status', v_order.status,
    'station', jsonb_build_object('id', v_station.id, 'name', v_station.name, 'lat', v_station.lat, 'lng', v_station.lng),
    'waypoints', coalesce((
      select jsonb_agg(jsonb_build_object('label', coalesce(e.location, e.description), 'lat', e.lat, 'lng', e.lng,
                                          'at', e.created_at) order by e.created_at)
      from public.order_events e
      where e.order_id = p_order and e.lat is not null and e.lng is not null), '[]'::jsonb),
    'courier', v_courier,
    'compartment', v_compartment
  );
end;
$$;

revoke execute on function public.courier_update_location(double precision, double precision, numeric),
  public.order_tracking(uuid) from public, anon;
grant execute on function public.courier_update_location(double precision, double precision, numeric),
  public.order_tracking(uuid) to authenticated;
