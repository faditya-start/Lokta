begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000006a1', 'Overdue Station', 'mrt', -6.29, 106.79, true);
insert into public.compartments (id, station_id, number, size, status, has_parcel) values
  ('00000000-0000-4000-8000-0000000006c1', '00000000-0000-4000-8000-0000000006a1', 1, 'S', 'occupied', true),
  ('00000000-0000-4000-8000-0000000006c2', '00000000-0000-4000-8000-0000000006a1', 2, 'S', 'occupied', true),
  ('00000000-0000-4000-8000-0000000006c3', '00000000-0000-4000-8000-0000000006a1', 3, 'S', 'occupied', true),
  ('00000000-0000-4000-8000-0000000006c4', '00000000-0000-4000-8000-0000000006a1', 4, 'S', 'occupied', true);

insert into ids values
  ('a', tests.create_user('od-a@test.local')),
  ('b', tests.create_user('od-b@test.local')),
  ('dev', tests.create_user('od-dev@test.local', 'device', '00000000-0000-4000-8000-0000000006a1'));

insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, ready_at, overdue_paid_until) values
  ('00000000-0000-4000-8000-0000000006e1', 'LKT600023', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000006a1', '00000000-0000-4000-8000-0000000006c1', 'S', 'ready_for_pickup', now() - interval '23 hours', null),
  ('00000000-0000-4000-8000-0000000006e2', 'LKT600025', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000006a1', '00000000-0000-4000-8000-0000000006c2', 'S', 'ready_for_pickup', now() - interval '25 hours', null),
  ('00000000-0000-4000-8000-0000000006e3', 'LKT600037', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000006a1', '00000000-0000-4000-8000-0000000006c3', 'S', 'ready_for_pickup', now() - interval '37 hours', null),
  ('00000000-0000-4000-8000-0000000006e4', 'LKT600038', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000006a1', '00000000-0000-4000-8000-0000000006c4', 'S', 'ready_for_pickup', now() - interval '37 hours', now() + interval '1 hour');

select tests.authenticate_as((select id from ids where name = 'dev'));
insert into vals select 'nonce', public.device_rotate_nonce() ->> 'nonce';

select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.order_access_state('00000000-0000-4000-8000-0000000006e1') ->> 'overdue')::boolean, false, 'within free storage');
select is((public.order_access_state('00000000-0000-4000-8000-0000000006e2') ->> 'blocks_due')::int, 1, 'one block due');
select is((public.order_access_state('00000000-0000-4000-8000-0000000006e2') ->> 'amount_due')::int, 2000, 'Rp2.000 due');
select is((public.order_access_state('00000000-0000-4000-8000-0000000006e3') ->> 'amount_due')::int, 4000, 'two blocks due');
select is((public.order_access_state('00000000-0000-4000-8000-0000000006e4') ->> 'overdue')::boolean, false, 'paid window extends access');

select throws_ok(
  format('select public.request_unlock(%L, %L, %L)', '00000000-0000-4000-8000-0000000006a1', (select v from vals where name = 'nonce'), '00000000-0000-4000-8000-0000000006e2'),
  'P0001', 'overdue_fee_unpaid', 'Mode 1 pickup blocked while overdue');
select is(
  public.request_unlock('00000000-0000-4000-8000-0000000006a1', (select v from vals where name = 'nonce'), '00000000-0000-4000-8000-0000000006e1') ->> 'status',
  'unlocking', 'free order still opens');

select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok($$ select public.order_access_state('00000000-0000-4000-8000-0000000006e2') $$,
                 'P0001', 'forbidden', 'only the owner sees access state');

select tests.clear_auth();
select is(public.mark_overdue_orders(), 2, 'cron marks the two unpaid overdue orders, not the paid one');

select * from finish();
rollback;
