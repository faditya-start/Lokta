begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000009a1', 'Overdue Pay Station', 'krl', -6.32, 106.67, true);
insert into public.compartments (id, station_id, number, size, status, has_parcel) values
  ('00000000-0000-4000-8000-0000000009c1', '00000000-0000-4000-8000-0000000009a1', 7, 'M', 'occupied', true),
  ('00000000-0000-4000-8000-0000000009c2', '00000000-0000-4000-8000-0000000009a1', 8, 'S', 'available', false);

insert into ids values
  ('a', tests.create_user('odp-a@test.local')),
  ('b', tests.create_user('odp-b@test.local')),
  ('dev', tests.create_user('odp-dev@test.local', 'device', '00000000-0000-4000-8000-0000000009a1'));
update public.profiles set pin_hash = extensions.crypt('123456', extensions.gen_salt('bf')) where id = (select id from ids where name = 'a');
update public.wallets set balance = 10000 where user_id = (select id from ids where name = 'a');

-- ready 1 h ago: the customer saves a QR while access is still free
insert into public.orders (id, code, customer_id, station_id, compartment_id, size, status, ready_at) values
  ('00000000-0000-4000-8000-0000000009e1', 'LKT900001', (select id from ids where name = 'a'),
   '00000000-0000-4000-8000-0000000009a1', '00000000-0000-4000-8000-0000000009c1', 'M', 'ready_for_pickup', now() - interval '1 hour');
select tests.authenticate_as((select id from ids where name = 'a'));
insert into vals select 'old', public.issue_access_token('00000000-0000-4000-8000-0000000009e1') ->> 'token';
insert into ids select 'pending', (public.create_order('00000000-0000-4000-8000-0000000009a1', 'S', 'ODP-2')).id;

-- the parcel then sits 25 h → overdue, one block
select tests.clear_auth();
update public.orders set ready_at = now() - interval '25 hours', status = 'overdue' where id = '00000000-0000-4000-8000-0000000009e1';
select tests.authenticate_as((select id from ids where name = 'b'));
select throws_ok($$ select public.pay_overdue('00000000-0000-4000-8000-0000000009e1', 'dana') $$, 'P0001', 'forbidden', 'only the owner pays');

select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.pay_overdue('00000000-0000-4000-8000-0000000009e1', 'lokta_credit', public.verify_pin('123456') ->> 'ticket') ->> 'amount')::int,
          2000, 'one block charged');
select is((select balance from public.wallets where user_id = auth.uid()), 8000, 'balance debited');
select is((select status from public.orders where id = '00000000-0000-4000-8000-0000000009e1'), 'ready_for_pickup'::public.order_status, 'back to ready');
select is((select access_version from public.orders where id = '00000000-0000-4000-8000-0000000009e1'), 2, 'version bumped');
select ok((select overdue_paid_until = ready_at + interval '36 hours' from public.orders where id = '00000000-0000-4000-8000-0000000009e1'),
          'paid through the end of the current block');
select throws_ok($$ select public.pay_overdue('00000000-0000-4000-8000-0000000009e1', 'dana') $$, 'P0001', 'nothing_due', 'cannot pay twice for the same block');

select tests.authenticate_as((select id from ids where name = 'dev'));
select throws_ok(format('select public.device_redeem_token(%L)', (select v from vals where name = 'old')),
                 'P0001', 'access_revoked', 'old QR dead after paying');

select tests.authenticate_as((select id from ids where name = 'a'));
insert into vals select 'new', public.issue_access_token('00000000-0000-4000-8000-0000000009e1') ->> 'token';
select tests.authenticate_as((select id from ids where name = 'dev'));
select is(public.device_redeem_token((select v from vals where name = 'new')) ->> 'status', 'unlocking', 'new QR opens the locker');

select tests.clear_auth();
select is((select count(*)::int from public.notifications where user_id = (select id from ids where name = 'a') and type = 'overdue_paid'),
          1, 'customer told a new QR is ready');

-- cancelling an unpaid order
select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.cancel_order((select id from ids where name = 'pending'))).status, 'cancelled'::public.order_status, 'pending order cancelled');
select is((select status from public.compartments where id = '00000000-0000-4000-8000-0000000009c2'), 'available'::public.compartment_status, 'compartment released');
select throws_ok($$ select public.cancel_order('00000000-0000-4000-8000-0000000009e1') $$, 'P0001', 'invalid_status', 'cannot cancel a ready order');

select * from finish();
rollback;
