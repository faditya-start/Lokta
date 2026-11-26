begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_table('public', t, t)
from unnest(array['profiles', 'stations', 'compartments', 'orders', 'unlock_commands']) t;

select is((select base_price from public.pricing_config where size = 'M'), 8000, 'medium price is Rp8.000');

create temp table new_user on commit drop as select tests.create_user('a@test.local') as id;
select is(
  (select role from public.profiles where id = (select id from new_user)),
  'customer'::public.user_role,
  'new auth user gets a customer profile'
);

select * from finish();
rollback;
