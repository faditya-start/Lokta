begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online, battery_pct, solar_watt) values
  ('00000000-0000-4000-8000-0000000014a1', 'Admin Station', 'mrt', -6.29, 106.79, true, 77, 140);
insert into public.compartments (id, station_id, number, size, status, temperature_c) values
  ('00000000-0000-4000-8000-0000000014c1', '00000000-0000-4000-8000-0000000014a1', 1, 'S', 'occupied', 28),
  ('00000000-0000-4000-8000-0000000014c2', '00000000-0000-4000-8000-0000000014a1', 2, 'S', 'reserved', 30),
  ('00000000-0000-4000-8000-0000000014c3', '00000000-0000-4000-8000-0000000014a1', 3, 'M', 'available', 29),
  ('00000000-0000-4000-8000-0000000014c4', '00000000-0000-4000-8000-0000000014a1', 4, 'L', 'maintenance', 29);

insert into ids values
  ('admin', tests.create_user('adm-admin@test.local', 'admin')),
  ('cust', tests.create_user('adm-cust@test.local')),
  ('kur', tests.create_user('adm-kur@test.local', 'courier')),
  ('dev', tests.create_user('adm-dev@test.local', 'device', '00000000-0000-4000-8000-0000000014a1'));
update public.profiles set full_name = 'Pelanggan Uji' where id = (select id from ids where name = 'cust');

insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, paid_at, ready_at) values
  ('00000000-0000-4000-8000-0000000014e1', 'LKT140001', (select id from ids where name = 'cust'),
   '00000000-0000-4000-8000-0000000014a1', '00000000-0000-4000-8000-0000000014c1', 'S', 'ready_for_pickup', now(), now() - interval '2 hours');

insert into public.anomalies (station_id, type, severity, note, created_at, resolved_at) values
  ('00000000-0000-4000-8000-0000000014a1', 'parcel_too_big', 'low', 'low one', now() - interval '1 minute', null),
  ('00000000-0000-4000-8000-0000000014a1', 'offline', 'high', 'high one', now() - interval '5 minutes', null),
  ('00000000-0000-4000-8000-0000000014a1', 'sensor_error', 'medium', 'done', now() - interval '1 day', now());

select tests.authenticate_as((select id from ids where name = 'admin'));

-- admin_stations
select is((select compartments_total from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 4, 'station counts all compartments');
select is((select occupied from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 1, 'occupied count');
select is((select maintenance from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 1, 'maintenance count');
select is((select available from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 1, 'available count');
select is((select open_anomalies from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 2, 'open anomalies count');
select is((select avg_temp_c from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 29.0::numeric, 'average temperature');
select is((select battery_pct from public.admin_stations() where id = '00000000-0000-4000-8000-0000000014a1'), 77, 'battery passed through');

-- admin_network_summary
select ok((public.admin_network_summary() ->> 'open_critical')::int >= 1, 'critical anomalies counted');
select is((public.admin_network_summary() ->> 'occupancy')::numeric,
          (select round(count(*) filter (where status = 'occupied')::numeric / nullif(count(*) filter (where status <> 'maintenance'), 0), 2)
           from public.compartments),
          'occupancy = occupied / non-maintenance');
select is((public.admin_network_summary() ->> 'stations_total')::int, (select count(*)::int from public.stations), 'stations total');
select is((public.admin_network_summary() ->> 'active_orders')::int,
          (select count(*)::int from public.orders where status in ('awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue')),
          'active orders');

-- admin_station_compartments
select is((select order_code from public.admin_station_compartments('00000000-0000-4000-8000-0000000014a1') where number = 1),
          'LKT140001', 'occupied compartment carries its order');
select is((select customer_name from public.admin_station_compartments('00000000-0000-4000-8000-0000000014a1') where number = 1),
          'Pelanggan Uji', 'and the customer name');
select ok((select order_id from public.admin_station_compartments('00000000-0000-4000-8000-0000000014a1') where number = 3) is null,
          'available compartment has no order');

-- admin_anomalies
select is((select count(*)::int from public.admin_anomalies(true, '00000000-0000-4000-8000-0000000014a1')), 2, 'open anomalies only');
select is((select severity from public.admin_anomalies(true, '00000000-0000-4000-8000-0000000014a1') limit 1), 'high'::public.severity, 'critical first');
select is((select count(*)::int from public.admin_anomalies(false, '00000000-0000-4000-8000-0000000014a1')), 3, 'all anomalies');
select is((select station_name from public.admin_anomalies(true, '00000000-0000-4000-8000-0000000014a1') limit 1), 'Admin Station', 'station name joined');

-- admin_daily_stats
select is((select count(*)::int from public.admin_daily_stats(7)), 7, 'one row per day');
select is((select max(day) from public.admin_daily_stats(7)), (now() at time zone 'Asia/Jakarta')::date, 'today last');
select throws_ok($$ select * from public.admin_daily_stats(0) $$, 'P0001', 'invalid_range', 'days out of range');

-- non-admins
select tests.authenticate_as((select id from ids where name = 'cust'));
select throws_ok($$ select public.admin_network_summary() $$, 'P0001', 'forbidden', 'customer refused');
select tests.authenticate_as((select id from ids where name = 'kur'));
select throws_ok($$ select * from public.admin_stations() $$, 'P0001', 'forbidden', 'courier refused');
select tests.authenticate_as((select id from ids where name = 'dev'));
select throws_ok($$ select * from public.admin_anomalies(true, null) $$, 'P0001', 'forbidden', 'device refused');

select * from finish();
rollback;
