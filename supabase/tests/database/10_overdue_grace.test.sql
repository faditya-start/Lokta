begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000010a1', 'Grace Station', 'krl', -6.32, 106.67, true);
insert into public.compartments (id, station_id, number, size, status, has_parcel) values
  ('00000000-0000-4000-8000-0000000010c1', '00000000-0000-4000-8000-0000000010a1', 1, 'S', 'occupied', true),
  ('00000000-0000-4000-8000-0000000010c2', '00000000-0000-4000-8000-0000000010a1', 2, 'S', 'occupied', true);
insert into ids values ('a', tests.create_user('grace-a@test.local'));

-- 10 minutes before the first overdue block ends (24 h free + 11 h 50 m)
insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, ready_at) values
  ('00000000-0000-4000-8000-0000000010e1', 'LKT100101', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000010a1',
   '00000000-0000-4000-8000-0000000010c1', 'S', 'overdue', now() - interval '35 hours 50 minutes'),
-- 2 hours into the first overdue block
  ('00000000-0000-4000-8000-0000000010e2', 'LKT100102', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000010a1',
   '00000000-0000-4000-8000-0000000010c2', 'S', 'overdue', now() - interval '26 hours');

select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.order_access_state('00000000-0000-4000-8000-0000000010e1') ->> 'amount_due')::int, 4000,
          'less than 30 minutes left in the block: the next block is charged too');
select is((public.pay_overdue('00000000-0000-4000-8000-0000000010e1', 'dana') ->> 'amount')::int, 4000,
          'charged amount matches the quoted amount');
select ok((select overdue_paid_until - now() >= interval '30 minutes' from public.orders where id = '00000000-0000-4000-8000-0000000010e1'),
          'a payment always leaves at least 30 minutes to collect');
select is((public.pay_overdue('00000000-0000-4000-8000-0000000010e2', 'dana') ->> 'amount')::int, 2000,
          'plenty of time left: only the running block is charged');
select ok((select overdue_paid_until - now() > interval '9 hours' from public.orders where id = '00000000-0000-4000-8000-0000000010e2'),
          'paid through the end of the running block');

select * from finish();
rollback;
