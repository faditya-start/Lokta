-- Admin management (PRD ADM-6, AUTH-3): stations, compartments, courier and device accounts.
-- Accounts are created here, server side, like seed.sql does: no service key ever reaches a client.

create or replace function public.admin_upsert_station(p_id uuid, p_name text, p_type text, p_address text,
                                                       p_lat double precision, p_lng double precision)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_id uuid;
begin
  if coalesce(trim(p_name), '') = '' or p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_type is null or p_type not in ('mrt', 'krl', 'lrt', 'apartment', 'office', 'campus') then
    raise exception 'invalid_station' using errcode = 'P0001';
  end if;

  if p_id is null then
    insert into public.stations (name, type, address, lat, lng)
    values (trim(p_name), p_type, nullif(trim(coalesce(p_address, '')), ''), p_lat, p_lng)
    returning id into v_id;
    insert into public.audit_logs (actor_id, action, target) values (v_uid, 'create_station', v_id::text);
  else
    update public.stations set name = trim(p_name), type = p_type,
      address = nullif(trim(coalesce(p_address, '')), ''), lat = p_lat, lng = p_lng
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'not_found' using errcode = 'P0001'; end if;
    insert into public.audit_logs (actor_id, action, target) values (v_uid, 'update_station', v_id::text);
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_add_compartments(p_station uuid, p_size public.compartment_size, p_count int)
returns int
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_first int;
begin
  if p_count is null or p_count < 1 or p_count > 20 then
    raise exception 'invalid_range' using errcode = 'P0001';
  end if;
  perform 1 from public.stations where id = p_station for update;
  if not found then raise exception 'not_found' using errcode = 'P0001'; end if;

  select coalesce(max(number), 0) + 1 into v_first from public.compartments where station_id = p_station;
  insert into public.compartments (station_id, number, size, temperature_c)
  select p_station, n, p_size, 28 from generate_series(v_first, v_first + p_count - 1) n;
  insert into public.audit_logs (actor_id, action, target, reason)
  values (v_uid, 'add_compartments', p_station::text, p_count || ' × ' || p_size);
  return v_first;
end;
$$;

-- internal: never callable by clients
create or replace function public._create_auth_user(p_email text, p_password text, p_full_name text, p_phone text)
returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new)
  values (v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          crypt(p_password, gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}',
          jsonb_build_object('full_name', p_full_name, 'phone', p_phone), now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', p_email, 'email_verified', true),
          'email', now(), now(), now());
  return v_id;
end;
$$;
revoke execute on function public._create_auth_user(text, text, text, text) from public, anon, authenticated;

create or replace function public.admin_create_account(p_email text, p_password text, p_full_name text, p_phone text,
                                                       p_role public.user_role, p_station uuid default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_email text := lower(trim(coalesce(p_email, '')));
  v_id uuid;
begin
  if p_role not in ('courier', 'device') then raise exception 'invalid_role' using errcode = 'P0001'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'invalid_email' using errcode = 'P0001'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'weak_password' using errcode = 'P0001'; end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'email_taken' using errcode = 'P0001';
  end if;
  if p_role = 'device' then
    if p_station is null or not exists (select 1 from public.stations where id = p_station) then
      raise exception 'invalid_station' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.profiles where role = 'device' and station_id = p_station) then
      raise exception 'station_has_device' using errcode = 'P0001';
    end if;
  end if;

  v_id := public._create_auth_user(v_email, p_password, nullif(trim(coalesce(p_full_name, '')), ''),
                                   nullif(trim(coalesce(p_phone, '')), ''));
  update public.profiles set role = p_role, station_id = case when p_role = 'device' then p_station end where id = v_id;
  insert into public.audit_logs (actor_id, action, target) values (v_uid, 'create_account', v_email);
  return v_id;
end;
$$;

create or replace function public.admin_set_account_active(p_user uuid, p_active boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
  v_role public.user_role;
begin
  select role into v_role from public.profiles where id = p_user;
  if v_role is null or v_role not in ('courier', 'device') then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  -- Supabase Auth refuses sign-in and token refresh for a banned user
  update auth.users set banned_until = case when p_active then null else 'infinity'::timestamptz end where id = p_user;
  insert into public.audit_logs (actor_id, action, target)
  values (v_uid, case when p_active then 'enable_account' else 'disable_account' end, p_user::text);
end;
$$;

create or replace function public.admin_accounts(p_role public.user_role)
returns table (id uuid, full_name text, phone text, email text, role public.user_role, station_id uuid,
               station_name text, active boolean, active_tasks int, delivered int)
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := public._require_role(array['admin']::public.user_role[]);
begin
  return query
  select p.id, p.full_name, p.phone, u.email::text, p.role, p.station_id, s.name,
         (u.banned_until is null or u.banned_until < now()),
         (select count(*)::int from public.orders o where o.courier_id = p.id and o.status in ('awaiting_dropoff', 'in_transit')),
         -- delivered = put in a locker (ready_at is set when the door closes on the parcel)
         (select count(*)::int from public.orders o where o.courier_id = p.id and o.ready_at is not null)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.stations s on s.id = p.station_id
  where p.role = p_role
  order by p.full_name nulls last;
end;
$$;

revoke execute on function public.admin_upsert_station(uuid, text, text, text, double precision, double precision),
  public.admin_add_compartments(uuid, public.compartment_size, int),
  public.admin_create_account(text, text, text, text, public.user_role, uuid),
  public.admin_set_account_active(uuid, boolean), public.admin_accounts(public.user_role)
  from public, anon;
grant execute on function public.admin_upsert_station(uuid, text, text, text, double precision, double precision),
  public.admin_add_compartments(uuid, public.compartment_size, int),
  public.admin_create_account(text, text, text, text, public.user_role, uuid),
  public.admin_set_account_active(uuid, boolean), public.admin_accounts(public.user_role)
  to authenticated;
