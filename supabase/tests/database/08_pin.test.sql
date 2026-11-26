begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

create temp table ids (name text primary key, id uuid) on commit drop;
create temp table vals (name text primary key, v text) on commit drop;
grant select, insert on ids, vals to authenticated;

insert into public.stations (id, name, type, lat, lng, is_online) values
  ('00000000-0000-4000-8000-0000000008a1', 'PIN Station', 'office', -6.2, 106.8, true);
insert into public.compartments (station_id, number, size) values
  ('00000000-0000-4000-8000-0000000008a1', 1, 'S'),
  ('00000000-0000-4000-8000-0000000008a1', 2, 'S'),
  ('00000000-0000-4000-8000-0000000008a1', 3, 'S');

insert into ids values
  ('a', tests.create_user('pin-a@test.local')),
  ('b', tests.create_user('pin-b@test.local'));
update public.profiles set pin_hash = extensions.crypt('123456', extensions.gen_salt('bf'))
where id in ((select id from ids where name = 'a'), (select id from ids where name = 'b'));
update public.wallets set balance = 100000 where user_id = (select id from ids where name = 'a');

-- B gets a ticket to try against A's payment later; C has no PIN at all
insert into ids values ('c', tests.create_user('pin-c@test.local'));
select tests.authenticate_as((select id from ids where name = 'b'));
insert into vals select 'b_ticket', public.verify_pin('123456') ->> 'ticket';

select tests.authenticate_as((select id from ids where name = 'a'));
insert into ids select 'o1', (public.create_order('00000000-0000-4000-8000-0000000008a1', 'S', 'PIN-1')).id;
insert into ids select 'o2', (public.create_order('00000000-0000-4000-8000-0000000008a1', 'S', 'PIN-2')).id;

select is(public.verify_pin('000000') ->> 'attempts_left', '4', 'first wrong attempt counted');
select is(public.verify_pin('000000') ->> 'attempts_left', '3', 'count persists across calls');
select public.verify_pin('000000');
select public.verify_pin('000000');
select is(public.verify_pin('000000') ->> 'error', 'pin_locked', 'fifth wrong attempt locks');
select is(public.verify_pin('123456') ->> 'error', 'pin_locked', 'even the right PIN is refused while locked');

select tests.clear_auth();
update public.profiles set pin_locked_until = now() - interval '1 second' where id = (select id from ids where name = 'a');
select tests.authenticate_as((select id from ids where name = 'a'));
select is((public.verify_pin('123456') ->> 'ok')::boolean, true, 'unlocks after the lock expires and returns a ticket');

insert into vals select 't', public.verify_pin('123456') ->> 'ticket';
select lives_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'o1'), 'lokta_credit', (select v from vals where name = 't')),
                'ticket pays');
select throws_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'o2'), 'lokta_credit', (select v from vals where name = 't')),
                 'P0001', 'invalid_pin_ticket', 'ticket is single-use');
select throws_ok(format('select public.pay_order(%L, %L)', (select id from ids where name = 'o2'), 'lokta_credit'),
                 'P0001', 'invalid_pin_ticket', 'credit needs a ticket');

insert into vals select 'old', public.verify_pin('123456') ->> 'ticket';
select tests.clear_auth();
update public.pin_tickets set expires_at = now() - interval '1 second' where used_at is null and user_id = (select id from ids where name = 'a');
select tests.authenticate_as((select id from ids where name = 'a'));
select throws_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'o2'), 'lokta_credit', (select v from vals where name = 'old')),
                 'P0001', 'invalid_pin_ticket', 'expired ticket rejected');
select throws_ok(format('select public.pay_order(%L, %L, %L)', (select id from ids where name = 'o2'), 'lokta_credit', (select v from vals where name = 'b_ticket')),
                 'P0001', 'invalid_pin_ticket', 'another user''s ticket rejected');
select throws_ok($$ select public.set_pin('111111') $$, 'P0001', 'invalid_pin_ticket', 'changing PIN needs a ticket');

select tests.authenticate_as((select id from ids where name = 'c'));
select is(public.verify_pin('999999') ->> 'error', 'pin_not_set', 'user without a PIN is told so');

select * from finish();
rollback;
