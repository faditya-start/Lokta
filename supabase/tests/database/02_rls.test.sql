begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

-- fixtures (as postgres)
create temp table ids (name text primary key, id uuid) on commit drop;
grant select on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online)
values ('00000000-0000-4000-8000-0000000000a1', 'RLS Station', 'mrt', -6.29, 106.79, true);
insert into public.compartments (id, station_id, number, size, status)
values ('00000000-0000-4000-8000-0000000000c1', '00000000-0000-4000-8000-0000000000a1', 1, 'M', 'reserved');

insert into ids values
  ('cust_a', tests.create_user('rls-a@test.local')),
  ('cust_b', tests.create_user('rls-b@test.local')),
  ('courier', tests.create_user('rls-k@test.local', 'courier')),
  ('admin', tests.create_user('rls-admin@test.local', 'admin')),
  ('device', tests.create_user('rls-dev@test.local', 'device', '00000000-0000-4000-8000-0000000000a1'));

insert into public.orders (code, customer_id, station_id, compartment_id, size, status)
values ('LKT000001', (select id from ids where name = 'cust_a'),
        '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c1', 'M', 'awaiting_dropoff');

-- customer B
select tests.authenticate_as((select id from ids where name = 'cust_b'));
select is((select count(*)::int from public.orders where station_id = '00000000-0000-4000-8000-0000000000a1'), 0, 'customer B cannot see A''s order');

-- customer A
select tests.authenticate_as((select id from ids where name = 'cust_a'));
select is((select count(*)::int from public.orders where station_id = '00000000-0000-4000-8000-0000000000a1'), 1, 'customer A sees own order');
select throws_ok($$ update public.orders set total = 0 $$, '42501', null, 'customer cannot update orders directly');
select throws_ok($$ update public.profiles set role = 'admin' where id = auth.uid() $$, '42501', null, 'customer cannot escalate role');
select throws_ok($$ select pin_hash from public.profiles $$, '42501', null, 'pin_hash not readable');
select lives_ok($$ update public.profiles set full_name = 'Nilla' where id = auth.uid() $$, 'customer can edit own name');
select is((select count(*)::int from public.stations where id = '00000000-0000-4000-8000-0000000000a1'), 1, 'stations readable by any signed-in user');

-- courier
select tests.authenticate_as((select id from ids where name = 'courier'));
select is((select count(*)::int from public.orders where station_id = '00000000-0000-4000-8000-0000000000a1'), 1, 'courier sees unassigned awaiting order');

-- admin
select tests.authenticate_as((select id from ids where name = 'admin'));
select is((select count(*)::int from public.orders where station_id = '00000000-0000-4000-8000-0000000000a1'), 1, 'admin sees all');

-- device
select tests.authenticate_as((select id from ids where name = 'device'));
select is((select count(*)::int from public.orders where station_id = '00000000-0000-4000-8000-0000000000a1'), 1, 'device sees orders at its station');

select * from finish();
rollback;
