begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000007a1', 'Token Station X', 'mrt', -6.29, 106.79, true),
  ('00000000-0000-4000-8000-0000000007a2', 'Token Station Y', 'mrt', -6.27, 106.80, true);
insert into public.compartments (id, station_id, number, size, status, has_parcel) values
  ('00000000-0000-4000-8000-0000000007c1', '00000000-0000-4000-8000-0000000007a1', 5, 'S', 'occupied', true),
  ('00000000-0000-4000-8000-0000000007c2', '00000000-0000-4000-8000-0000000007a1', 6, 'S', 'reserved', false);

insert into ids values
  ('a', tests.create_user('tok-a@test.local')),
  ('b', tests.create_user('tok-b@test.local')),
  ('dev_x', tests.create_user('tok-devx@test.local', 'device', '00000000-0000-4000-8000-0000000007a1')),
  ('dev_y', tests.create_user('tok-devy@test.local', 'device', '00000000-0000-4000-8000-0000000007a2'));

insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, ready_at) values
  ('00000000-0000-4000-8000-0000000007e1', 'LKT700001', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000007a1', '00000000-0000-4000-8000-0000000007c1', 'S', 'ready_for_pickup', now() - interval '1 hour'),
  ('00000000-0000-4000-8000-0000000007e2', 'LKT700002', (select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000007a1', '00000000-0000-4000-8000-0000000007c2', 'S', 'awaiting_dropoff', null);

-- customer A
select tests.authenticate_as((select id from ids where name = 'a'));
insert into vals select 'tok', public.issue_access_token('00000000-0000-4000-8000-0000000007e1') ->> 'token';
select ok((select v from vals where name = 'tok') ~ '^lk_[A-Za-z0-9_-]{32}$', 'token is lk_ + 32 base64url chars');
select ok((public.issue_access_token('00000000-0000-4000-8000-0000000007e1') ->> 'qr') like 'LOKTA:A:lk_%', 'QR payload uses the shared format');
select throws_ok($$ select public.issue_access_token('00000000-0000-4000-8000-0000000007e2') $$,
                 'P0001', 'not_ready', 'no QR before the parcel is in the locker');

-- customer B
select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok($$ select public.issue_access_token('00000000-0000-4000-8000-0000000007e1') $$,
                 'P0001', 'forbidden', 'only the owner gets a QR');

-- device at the wrong station
select tests.authenticate_as((select id from ids where name = 'dev_y'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'tok')),
                 'P0001', 'wrong_station', 'wrong station rejected');

-- device at the right station
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select throws_ok($$ select public.device_redeem_token('lk_nope') $$, 'P0001', 'invalid_token', 'unknown token rejected');
select is(public.device_redeem_token((select v from vals where name = 'tok')) ->> 'status', 'unlocking', 'right station opens');
select tests.clear_auth();
select is((select purpose from public.unlock_commands order by created_at desc limit 1), 'pickup', 'pickup command created');

-- saved QR after the window passed, before the cron marked the order
update public.orders set ready_at = now() - interval '25 hours' where id = '00000000-0000-4000-8000-0000000007e1';
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'tok')),
                 'P0001', 'overdue_fee_unpaid', 'saved QR rejected once the window passes, even before the cron');

-- an older access version
select tests.clear_auth();
update public.orders set ready_at = now() - interval '1 hour', access_version = access_version + 1
where id = '00000000-0000-4000-8000-0000000007e1';
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'tok')),
                 'P0001', 'access_revoked', 'old version rejected');

-- already collected
select tests.clear_auth();
update public.orders set status = 'completed' where id = '00000000-0000-4000-8000-0000000007e1';
select tests.authenticate_as((select id from ids where name = 'dev_x'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'tok')),
                 'P0001', 'already_picked_up', 'completed order rejected');

-- customers cannot redeem tokens themselves
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'tok')),
                 'P0001', 'forbidden', 'only devices redeem');

select * from finish();
rollback;
