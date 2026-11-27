begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000017a1', 'Track Station', 'mrt', -6.29245, 106.79295, true);
insert into public.compartments (id, station_id, number, size, status, temperature_c) values
  ('00000000-0000-4000-8000-0000000017c1', '00000000-0000-4000-8000-0000000017a1', 1, 'S', 'reserved', 28),
  ('00000000-0000-4000-8000-0000000017c2', '00000000-0000-4000-8000-0000000017a1', 2, 'S', 'occupied', 30.5);

insert into ids values
  ('a', tests.create_user('trk-a@test.local')),
  ('b', tests.create_user('trk-b@test.local')),
  ('k', tests.create_user('trk-k@test.local', 'courier')),
  ('admin', tests.create_user('trk-admin@test.local', 'admin'));

insert into public.orders (id, code, customer_id, courier_id, station_id, compartment_id, size, status, paid_at, ready_at) values
  ('00000000-0000-4000-8000-0000000017e1', 'LKT170001', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
   '00000000-0000-4000-8000-0000000017a1', '00000000-0000-4000-8000-0000000017c1', 'S', 'in_transit', now(), null),
  ('00000000-0000-4000-8000-0000000017e2', 'LKT170002', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
   '00000000-0000-4000-8000-0000000017a1', '00000000-0000-4000-8000-0000000017c2', 'S', 'ready_for_pickup', now(), now());
insert into public.order_events (order_id, status, description, location, lat, lng, created_at) values
  ('00000000-0000-4000-8000-0000000017e1', 'in_transit', 'Transit Hub', 'Transit Hub, Jakarta Selatan', -6.2615, 106.8106, now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000017e1', 'awaiting_dropoff', 'Paid', 'Gudang Penjual, BSD City', -6.3017, 106.6527, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-0000000017e1', 'in_transit', 'No coordinates', 'Somewhere', null, null, now());

-- courier reports a position
select tests.authenticate_as((select id from ids where name = 'k'));
select lives_ok($$ select public.courier_update_location(-6.27, 106.80) $$, 'courier reports a position');
select lives_ok($$ select public.courier_update_location(-6.275, 106.795, 12) $$, 'and again');
select throws_ok($$ select public.courier_update_location(95, 106.8) $$, 'P0001', 'invalid_location', 'latitude out of range');
select tests.clear_auth();
select is((select count(*)::int from public.courier_locations where courier_id = (select id from ids where name = 'k')), 1,
          'one row per courier');

select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok($$ select public.courier_update_location(-6.27, 106.80) $$, 'P0001', 'forbidden', 'customers cannot report');

-- the customer tracks an in-transit order
select is((public.order_tracking('00000000-0000-4000-8000-0000000017e1') -> 'courier' ->> 'lat')::float8, -6.275::float8, 'courier position shown');
select is((public.order_tracking('00000000-0000-4000-8000-0000000017e1') -> 'waypoints' -> 0 ->> 'label'), 'Gudang Penjual, BSD City',
          'waypoints in time order, only those with coordinates');
select is(jsonb_array_length(public.order_tracking('00000000-0000-4000-8000-0000000017e1') -> 'waypoints'), 2, 'two waypoints');
select is((public.order_tracking('00000000-0000-4000-8000-0000000017e1') -> 'station' ->> 'name'), 'Track Station', 'station included');

-- a stale position is hidden
select tests.clear_auth();
update public.courier_locations set updated_at = now() - interval '11 minutes' where courier_id = (select id from ids where name = 'k');
select tests.authenticate_as((select id from ids where name = 'a'));
select ok(jsonb_typeof(public.order_tracking('00000000-0000-4000-8000-0000000017e1') -> 'courier') = 'null', 'stale position hidden');

-- a parcel in the locker shows its compartment temperature, never the courier
select is((public.order_tracking('00000000-0000-4000-8000-0000000017e2') -> 'compartment' ->> 'temperature_c')::numeric, 30.5,
          'locker temperature for a stored parcel');

-- nobody else sees it
select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok($$ select public.order_tracking('00000000-0000-4000-8000-0000000017e1') $$, 'P0001', 'forbidden', 'another customer refused');
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok($$ select public.order_tracking('00000000-0000-4000-8000-0000000017e1') $$, 'P0001', 'forbidden', 'courier refused');
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok($$ select * from public.courier_locations $$, '42501', null, 'positions table is not readable by clients');

select * from finish();
rollback;
