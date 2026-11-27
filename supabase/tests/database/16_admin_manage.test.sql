begin;
create extension if not exists pgtap with schema extensions;
select plan(33);

create temp table ids (name text primary key, id uuid) on commit drop;
grant select, insert, update on ids to authenticated;

insert into ids values
  ('admin', tests.create_user('mng-admin@test.local', 'admin')),
  ('cust', tests.create_user('mng-cust@test.local')),
  ('kur', tests.create_user('mng-kur@test.local', 'courier'));

-- a station whose numbers have a gap: 1..14 and 16
insert into public.stations (id, name, type, lat, lng) values
  ('00000000-0000-4000-8000-0000000016a1', 'Gap Station', 'krl', -6.30, 106.70);
insert into public.compartments (station_id, number, size)
select '00000000-0000-4000-8000-0000000016a1'::uuid, n, 'S'::public.compartment_size from generate_series(1, 14) n union all
select '00000000-0000-4000-8000-0000000016a1', 16, 'L';

select tests.authenticate_as((select id from ids where name = 'admin'));

-- stations
insert into ids select 'st', public.admin_upsert_station(null, 'Stasiun Baru', 'lrt', 'Jl. Baru', -6.2, 106.8);
select tests.clear_auth();
select is((select name from public.stations where id = (select id from ids where name = 'st')), 'Stasiun Baru', 'station created');
select tests.authenticate_as((select id from ids where name = 'admin'));
select is(public.admin_upsert_station((select id from ids where name = 'st'), 'Stasiun Baru 2', 'lrt', null, -6.2, 106.8),
          (select id from ids where name = 'st'), 'station updated');
select throws_ok($$ select public.admin_upsert_station(null, 'X', 'mrt', null, 91, 106) $$, 'P0001', 'invalid_station', 'latitude out of range');
select throws_ok($$ select public.admin_upsert_station(null, 'X', 'mall', null, -6, 106) $$, 'P0001', 'invalid_station', 'unknown station type');
select throws_ok($$ select public.admin_upsert_station(null, '  ', 'mrt', null, -6, 106) $$, 'P0001', 'invalid_station', 'empty name');
select throws_ok($$ select public.admin_upsert_station('00000000-0000-4000-8000-0000000016ff', 'X', 'mrt', null, -6, 106) $$,
                 'P0001', 'not_found', 'unknown station id');

-- compartments
select is(public.admin_add_compartments('00000000-0000-4000-8000-0000000016a1', 'M', 2), 17, 'numbering continues after the highest');
select tests.clear_auth();
select is((select array_agg(number || size::text order by number) from public.compartments
           where station_id = '00000000-0000-4000-8000-0000000016a1' and number > 16), array['17M', '18M'], 'two M compartments added');
select tests.authenticate_as((select id from ids where name = 'admin'));
select is(public.admin_add_compartments((select id from ids where name = 'st'), 'S', 1), 1, 'empty station starts at 1');
select throws_ok($$ select public.admin_add_compartments('00000000-0000-4000-8000-0000000016a1', 'S', 0) $$, 'P0001', 'invalid_range', 'count 0');
select throws_ok($$ select public.admin_add_compartments('00000000-0000-4000-8000-0000000016a1', 'S', 21) $$, 'P0001', 'invalid_range', 'count 21');

-- accounts
insert into ids select 'new', public.admin_create_account('Kurir.Baru@Test.local ', 'rahasia123', 'Kurir Baru', '0812', 'courier');
select tests.clear_auth();
select is((select email from auth.users where id = (select id from ids where name = 'new')), 'kurir.baru@test.local', 'email normalised');
select ok((select encrypted_password = extensions.crypt('rahasia123', encrypted_password) from auth.users
           where id = (select id from ids where name = 'new')), 'password stored as bcrypt');
select is((select role from public.profiles where id = (select id from ids where name = 'new')), 'courier'::public.user_role, 'role set');
select is((select full_name from public.profiles where id = (select id from ids where name = 'new')), 'Kurir Baru', 'name set');
select tests.authenticate_as((select id from ids where name = 'admin'));
select throws_ok($$ select public.admin_create_account('kurir.baru@test.local', 'rahasia123', 'X', null, 'courier') $$,
                 'P0001', 'email_taken', 'email taken');
select throws_ok($$ select public.admin_create_account('a@test.local', 'pendek', 'X', null, 'courier') $$, 'P0001', 'weak_password', 'short password');
select throws_ok($$ select public.admin_create_account('b@test.local', 'rahasia123', 'X', null, 'admin') $$, 'P0001', 'invalid_role', 'admin role refused');
select throws_ok($$ select public.admin_create_account('c@test.local', 'rahasia123', 'X', null, 'device') $$, 'P0001', 'invalid_station', 'device needs a station');
select lives_ok($$ select public.admin_create_account('dev-gap@test.local', 'rahasia123', 'Perangkat Gap', null, 'device',
                                                      '00000000-0000-4000-8000-0000000016a1') $$, 'device created');
select throws_ok($$ select public.admin_create_account('dev-gap2@test.local', 'rahasia123', 'X', null, 'device',
                                                       '00000000-0000-4000-8000-0000000016a1') $$, 'P0001', 'station_has_device', 'one device per station');

-- enable / disable: an open session must stop working at once, not when its token expires
select tests.clear_auth();
insert into auth.sessions (id, user_id) values (gen_random_uuid(), (select id from ids where name = 'new'));
select tests.authenticate_as((select id from ids where name = 'admin'));
select lives_ok(format('select public.admin_set_account_active(%L, false)', (select id from ids where name = 'new')), 'disable');
select tests.clear_auth();
select is((select banned_until from auth.users where id = (select id from ids where name = 'new')), 'infinity'::timestamptz, 'banned');
select is((select count(*)::int from auth.sessions where user_id = (select id from ids where name = 'new')), 0, 'sessions revoked');
select tests.authenticate_as((select id from ids where name = 'new'));
select ok(public.auth_role() is null, 'a still-valid token of a disabled account has no role');
select throws_ok(format('select public.courier_pickup(%L)', (select id from public.orders where code = 'LKT000101')),
                 'P0001', 'forbidden', 'a disabled courier cannot act with an old token');
select tests.authenticate_as((select id from ids where name = 'admin'));
select throws_ok(format('select public.admin_set_account_active(%L, false)', (select id from ids where name = 'cust')),
                 'P0001', 'forbidden', 'customers cannot be disabled here');

-- listing
select ok((select delivered >= 1 and active from public.admin_accounts('courier') where id = 'ac000000-0000-4000-8000-000000000002'),
          'seed courier listed with deliveries');
select is((select active from public.admin_accounts('courier') where id = (select id from ids where name = 'new')), false, 'disabled shown');
select lives_ok(format('select public.admin_set_account_active(%L, true)', (select id from ids where name = 'new')), 'enable');
select tests.authenticate_as((select id from ids where name = 'new'));
select is(public.auth_role(), 'courier'::public.user_role, 're-enabled account has its role back');
select tests.authenticate_as((select id from ids where name = 'admin'));

-- non-admins and the internal helper
select tests.authenticate_as((select id from ids where name = 'kur'));
select throws_ok($$ select public.admin_add_compartments('00000000-0000-4000-8000-0000000016a1', 'S', 1) $$, 'P0001', 'forbidden', 'courier refused');
select throws_ok($$ select public._create_auth_user('x@test.local', 'rahasia123', 'X', null) $$, '42501', null, 'helper not callable by clients');

select * from finish();
rollback;
