begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000011a1', 'Courier Station X', 'mrt', -6.29, 106.79, true);
insert into public.compartments (id, station_id, number, size, status) values
  ('00000000-0000-4000-8000-0000000011c1', '00000000-0000-4000-8000-0000000011a1', 1, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000011c2', '00000000-0000-4000-8000-0000000011a1', 2, 'M', 'available'),
  ('00000000-0000-4000-8000-0000000011c3', '00000000-0000-4000-8000-0000000011a1', 3, 'L', 'available'),
  ('00000000-0000-4000-8000-0000000011c4', '00000000-0000-4000-8000-0000000011a1', 4, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000011c5', '00000000-0000-4000-8000-0000000011a1', 5, 'S', 'reserved');

insert into ids values
  ('a', tests.create_user('cour-a@test.local')),
  ('k1', tests.create_user('cour-k1@test.local', 'courier')),
  ('k2', tests.create_user('cour-k2@test.local', 'courier'));

insert into public.orders (id, code, customer_id, courier_id, station_id, compartment_id, size, status, paid_at) values
  ('00000000-0000-4000-8000-0000000011e1', 'LKT110001', (select id from ids where name = 'a'), null,
   '00000000-0000-4000-8000-0000000011a1', '00000000-0000-4000-8000-0000000011c1', 'S', 'awaiting_dropoff', now()),
  ('00000000-0000-4000-8000-0000000011e2', 'LKT110002', (select id from ids where name = 'a'), (select id from ids where name = 'k1'),
   '00000000-0000-4000-8000-0000000011a1', '00000000-0000-4000-8000-0000000011c4', 'S', 'awaiting_dropoff', now()),
  ('00000000-0000-4000-8000-0000000011e3', 'LKT110003', (select id from ids where name = 'a'), null,
   '00000000-0000-4000-8000-0000000011a1', '00000000-0000-4000-8000-0000000011c5', 'S', 'awaiting_dropoff', now());

-- K1 picks up from the seller
select tests.authenticate_as((select id from ids where name = 'k1'));
select is((public.courier_pickup('00000000-0000-4000-8000-0000000011e1')).status, 'in_transit'::public.order_status,
          'courier picks up from the seller');
select tests.clear_auth();
select is((select courier_id from public.orders where id = '00000000-0000-4000-8000-0000000011e1'),
          (select id from ids where name = 'k1'), 'order claimed by K1');
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'a') and type = 'in_transit'),
          1, 'customer told the parcel is on the way');

select tests.authenticate_as((select id from ids where name = 'k1'));
select throws_ok($$ select public.courier_pickup('00000000-0000-4000-8000-0000000011e1') $$,
                 'P0001', 'invalid_status', 'cannot pick up twice');

-- K2 on an order already claimed by K1
select tests.authenticate_as((select id from ids where name = 'k2'));
select throws_ok($$ select public.courier_pickup('00000000-0000-4000-8000-0000000011e2') $$,
                 'P0001', 'order_taken', 'another courier''s order is refused');

-- customers cannot pick up
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok($$ select public.courier_pickup('00000000-0000-4000-8000-0000000011e3') $$,
                 'P0001', 'forbidden', 'customers cannot pick up');

-- report a problem: order e1 is K1's, in #1 (S)
select tests.authenticate_as((select id from ids where name = 'k1'));
select is(public.courier_report_problem('00000000-0000-4000-8000-0000000011e1', 'parcel_too_big') ->> 'size', 'M',
          'too big -> next size up');
select tests.clear_auth();
select is((select c.number from public.orders o join public.compartments c on c.id = o.compartment_id
           where o.id = '00000000-0000-4000-8000-0000000011e1'), 2, 'moved to #2');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000011c1'),
          'available'::public.compartment_status, 'old compartment freed');

-- the order is now in #2 (the only M): reporting it broken finds no other M
select tests.authenticate_as((select id from ids where name = 'k1'));
select is(public.courier_report_problem('00000000-0000-4000-8000-0000000011e1', 'compartment_broken') ->> 'status', 'no_replacement',
          'no other M free -> order unchanged');
select tests.clear_auth();
select is((select c.number from public.orders o join public.compartments c on c.id = o.compartment_id
           where o.id = '00000000-0000-4000-8000-0000000011e1'), 2, 'still #2');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000011c2'),
          'maintenance'::public.compartment_status, 'broken compartment taken out of service');
select is((select count(*)::int from public.anomalies where station_id = '00000000-0000-4000-8000-0000000011a1'
           and type = 'compartment_broken'), 1, 'anomaly recorded even without a replacement');

select tests.authenticate_as((select id from ids where name = 'k1'));
select throws_ok($$ select public.courier_report_problem('00000000-0000-4000-8000-0000000011e1', 'bad_kind') $$,
                 'P0001', 'invalid_kind', 'unknown problem kind');

select * from finish();
rollback;
