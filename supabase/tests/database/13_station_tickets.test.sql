begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online, current_nonce, nonce_expires_at) values
  ('00000000-0000-4000-8000-0000000013a1', 'Ticket Station', 'mrt', -6.29, 106.79, true, 'feedfeedfeedfeed', now() + interval '1 hour'),
  ('00000000-0000-4000-8000-0000000013a2', 'Ticket Station B', 'mrt', -6.30, 106.80, true, 'beefbeefbeefbeef', now() + interval '1 hour');
insert into public.compartments (id, station_id, number, size, status) values
  ('00000000-0000-4000-8000-0000000013c1', '00000000-0000-4000-8000-0000000013a1', 1, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000013c2', '00000000-0000-4000-8000-0000000013a1', 2, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000013c3', '00000000-0000-4000-8000-0000000013a2', 1, 'S', 'reserved'),
  ('00000000-0000-4000-8000-0000000013c4', '00000000-0000-4000-8000-0000000013a1', 3, 'S', 'occupied');

insert into ids values
  ('a', tests.create_user('tix-a@test.local')),
  ('k', tests.create_user('tix-k@test.local', 'courier')),
  ('k2', tests.create_user('tix-k2@test.local', 'courier'));

insert into public.orders (id, code, customer_id, courier_id, station_id, compartment_id, size, status, paid_at, ready_at) values
  ('00000000-0000-4000-8000-0000000013e1', 'LKT130001', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
   '00000000-0000-4000-8000-0000000013a1', '00000000-0000-4000-8000-0000000013c1', 'S', 'in_transit', now(), null),
  ('00000000-0000-4000-8000-0000000013e2', 'LKT130002', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
   '00000000-0000-4000-8000-0000000013a1', '00000000-0000-4000-8000-0000000013c2', 'S', 'in_transit', now(), null),
  ('00000000-0000-4000-8000-0000000013e3', 'LKT130003', (select id from ids where name = 'a'), (select id from ids where name = 'k'),
   '00000000-0000-4000-8000-0000000013a2', '00000000-0000-4000-8000-0000000013c3', 'S', 'in_transit', now(), null),
  ('00000000-0000-4000-8000-0000000013e4', 'LKT130004', (select id from ids where name = 'a'), null,
   '00000000-0000-4000-8000-0000000013a1', '00000000-0000-4000-8000-0000000013c4', 'S', 'ready_for_pickup', now(), now());

-- a courier's first open with a valid kiosk code returns a station ticket
select tests.authenticate_as((select id from ids where name = 'k'));
insert into vals select 'r1', public.request_unlock('00000000-0000-4000-8000-0000000013a1', 'feedfeedfeedfeed',
                                                     '00000000-0000-4000-8000-0000000013e1')::text;
select ok((select (v::jsonb) ->> 'ticket' from vals where name = 'r1') ~ '^st_[A-Za-z0-9_-]{32}$', 'courier gets a station ticket');
select ok((select ((v::jsonb) ->> 'ticket_expires_at')::timestamptz from vals where name = 'r1')
          between now() + interval '9 minutes' and now() + interval '11 minutes', 'ticket lives about 10 minutes');
select tests.clear_auth();
select is((select count(*)::int from public.station_tickets
           where ticket_hash = encode(digest((select (v::jsonb) ->> 'ticket' from vals where name = 'r1'), 'sha256'), 'hex')),
          1, 'only the hash is stored');

-- the kiosk code rotates away
update public.stations set current_nonce = 'cafecafecafecafe', prev_nonce = 'feedfeedfeedfeed',
  prev_nonce_expires_at = now() - interval '1 second' where id = '00000000-0000-4000-8000-0000000013a1';

select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok($$ select public.request_unlock('00000000-0000-4000-8000-0000000013a1', 'feedfeedfeedfeed', '00000000-0000-4000-8000-0000000013e2') $$,
                 'P0001', 'qr_expired', 'old code alone is refused');
select is((public.request_unlock('00000000-0000-4000-8000-0000000013a1', 'feedfeedfeedfeed', '00000000-0000-4000-8000-0000000013e2',
                                 (select (v::jsonb) ->> 'ticket' from vals where name = 'r1')) ->> 'status'),
          'unlocking', 'the ticket opens the next parcel at this station');
select ok((public.request_unlock('00000000-0000-4000-8000-0000000013a1', null, '00000000-0000-4000-8000-0000000013e2',
                                 (select (v::jsonb) ->> 'ticket' from vals where name = 'r1')) ->> 'ticket') is null,
          'a ticket is not renewed by using it');

-- bound to its station and its courier
select throws_ok(format($$ select public.request_unlock('00000000-0000-4000-8000-0000000013a2', null, '00000000-0000-4000-8000-0000000013e3', %L) $$,
                        (select (v::jsonb) ->> 'ticket' from vals where name = 'r1')),
                 'P0001', 'qr_expired', 'not valid at another station');
select tests.authenticate_as((select id from ids where name = 'k2'));
select throws_ok(format($$ select public.request_unlock('00000000-0000-4000-8000-0000000013a1', null, '00000000-0000-4000-8000-0000000013e2', %L) $$,
                        (select (v::jsonb) ->> 'ticket' from vals where name = 'r1')),
                 'P0001', 'qr_expired', 'not valid for another courier');

-- expired tickets are refused
select tests.clear_auth();
update public.station_tickets set expires_at = now() - interval '1 second';
select tests.authenticate_as((select id from ids where name = 'k'));
select throws_ok(format($$ select public.request_unlock('00000000-0000-4000-8000-0000000013a1', null, '00000000-0000-4000-8000-0000000013e2', %L) $$,
                        (select (v::jsonb) ->> 'ticket' from vals where name = 'r1')),
                 'P0001', 'qr_expired', 'expired ticket refused');

-- customers stay on the live code: no ticket issued, a ticket is not accepted
select tests.authenticate_as((select id from ids where name = 'a'));
select ok((public.request_unlock('00000000-0000-4000-8000-0000000013a1', 'cafecafecafecafe', '00000000-0000-4000-8000-0000000013e4') ->> 'ticket') is null,
          'customers get no ticket');
select tests.clear_auth();
insert into public.station_tickets (user_id, station_id, ticket_hash, expires_at)
values ((select id from ids where name = 'a'), '00000000-0000-4000-8000-0000000013a1', encode(digest('st_customer', 'sha256'), 'hex'), now() + interval '1 hour');
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok($$ select public.request_unlock('00000000-0000-4000-8000-0000000013a1', null, '00000000-0000-4000-8000-0000000013e4', 'st_customer') $$,
                 'P0001', 'qr_expired', 'customers cannot use a ticket');

-- clients cannot read tickets
select throws_ok($$ select count(*) from public.station_tickets $$, '42501', null, 'clients cannot read tickets at all');

select * from finish();
rollback;
