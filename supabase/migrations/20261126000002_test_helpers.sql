-- Helpers for pgTAP tests. Schema "tests" is not in the API's exposed schemas.
create schema if not exists tests;

create or replace function tests.create_user(
  p_email text,
  p_role public.user_role default 'customer',
  p_station uuid default null
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          crypt('password', gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', split_part(p_email, '@', 1)),
          now(), now());
  update public.profiles set role = p_role, station_id = p_station where id = v_id;
  return v_id;
end;
$$;

create or replace function tests.authenticate_as(p_uid uuid) returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

create or replace function tests.clear_auth() returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'postgres', true);
end;
$$;

revoke all on schema tests from public, anon;
grant usage on schema tests to authenticated;
revoke all on all functions in schema tests from public, anon;
grant execute on function tests.authenticate_as(uuid), tests.clear_auth() to authenticated;
