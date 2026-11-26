begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert on ids to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online, current_nonce, nonce_expires_at) values
  ('00000000-0000-4000-8000-0000000012a1', 'Review Station', 'mrt', -6.29, 106.79, true, 'abcd1234abcd1234', now() + interval '1 hour');
insert into public.compartments (id, station_id, number, size, status, door_state, has_parcel) values
  -- e1: parcel already inside #1
  ('00000000-0000-4000-8000-0000000012c1', '00000000-0000-4000-8000-0000000012a1', 1, 'S', 'reserved', 'locked', true),
  -- e2: door of #2 open
  ('00000000-0000-4000-8000-0000000012c2', '00000000-0000-4000-8000-0000000012a1', 2, 'S', 'reserved', 'open', false),
  -- e3: #3 shut and empty, with a pending unlock command
  ('00000000-0000-4000-8000-0000000012c3', '00000000-0000-4000-8000-0000000012a1', 3, 'S', 'reserved', 'locked', false),
  ('00000000-0000-4000-8000-0000000012c4', '00000000-0000-4000-8000-0000000012a1', 4, 'M', 'available', 'locked', false),
  -- e4: #5 in maintenance (broken, no replacement)
  ('00000000-0000-4000-8000-0000000012c5', '00000000-0000-4000-8000-0000000012a1', 5, 'L', 'maintenance', 'locked', false);

insert into ids values
  ('a', tests.create_user('rev-a@test.local')),
  ('k', tests.create_user('rev-k@test.local', 'courier'));

insert into public.orders (id, code, customer_id, courier_id, station_id, compartment_id, size, status, paid_at)
select v.id::uuid, v.code, (select id from ids where name = 'a'), (select id from ids where name = 'k'),
       '00000000-0000-4000-8000-0000000012a1', v.comp::uuid, v.size::public.compartment_size, 'in_transit', now()
from (values
  ('00000000-0000-4000-8000-0000000012e1', 'LKT120001', '00000000-0000-4000-8000-0000000012c1', 'S'),
  ('00000000-0000-4000-8000-0000000012e2', 'LKT120002', '00000000-0000-4000-8000-0000000012c2', 'S'),
  ('00000000-0000-4000-8000-0000000012e3', 'LKT120003', '00000000-0000-4000-8000-0000000012c3', 'S'),
  ('00000000-0000-4000-8000-0000000012e4', 'LKT120004', '00000000-0000-4000-8000-0000000012c5', 'L')
) as v(id, code, comp, size);

insert into public.unlock_commands (id, station_id, compartment_id, order_id, actor_id, purpose) values
  ('00000000-0000-4000-8000-0000000012f3', '00000000-0000-4000-8000-0000000012a1', '00000000-0000-4000-8000-0000000012c3',
   '00000000-0000-4000-8000-0000000012e3', (select id from ids where name = 'k'), 'dropoff');

select tests.authenticate_as((select id from ids where name = 'k'));

-- a compartment holding the parcel, or with its door open, cannot be given up
select throws_ok($$ select public.courier_report_problem('00000000-0000-4000-8000-0000000012e1', 'parcel_too_big') $$,
                 'P0001', 'door_open', 'refused while the parcel is inside');
select throws_ok($$ select public.courier_report_problem('00000000-0000-4000-8000-0000000012e2', 'compartment_broken') $$,
                 'P0001', 'door_open', 'refused while the door is open');

-- moving away cancels the pending unlock of the old compartment
select is(public.courier_report_problem('00000000-0000-4000-8000-0000000012e3', 'parcel_too_big') ->> 'compartment_number', '4',
          'moved to #4');
select tests.clear_auth();
select is((select status from public.unlock_commands where id = '00000000-0000-4000-8000-0000000012f3'),
          'failed'::public.unlock_status, 'pending command for the old compartment cancelled');
select is((select count(*)::int from public.anomalies where station_id = '00000000-0000-4000-8000-0000000012a1'), 1,
          'refused reports leave no anomaly');

-- unlock uses the order's current compartment
select tests.authenticate_as((select id from ids where name = 'k'));
select is(public.request_unlock('00000000-0000-4000-8000-0000000012a1', 'abcd1234abcd1234', '00000000-0000-4000-8000-0000000012e3') ->> 'compartment_number',
          '4', 'unlock opens the new compartment');
select tests.clear_auth();
select is((select compartment_id from public.unlock_commands where order_id = '00000000-0000-4000-8000-0000000012e3' and status = 'pending'),
          '00000000-0000-4000-8000-0000000012c4'::uuid, 'command targets the new compartment');

-- a compartment in maintenance is never opened for a drop-off
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok($$ select public.request_unlock('00000000-0000-4000-8000-0000000012a1', 'abcd1234abcd1234', '00000000-0000-4000-8000-0000000012e4') $$,
                 'P0001', 'compartment_unavailable', 'maintenance compartment refused');

select * from finish();
rollback;
