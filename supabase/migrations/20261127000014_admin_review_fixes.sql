-- Plan 4b review fixes: disabling an account takes effect at once.
-- banned_until only stops sign-in and token refresh; an access token already issued stays valid
-- for up to an hour. So a banned user has no role (every RPC gate and RLS policy reads
-- auth_role()), and their sessions are deleted so no refresh token survives either.

create or replace function public.auth_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select p.role
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid()
    and (u.banned_until is null or u.banned_until <= now())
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
  if not p_active then
    -- refresh tokens hang off sessions and go with them
    delete from auth.sessions where user_id = p_user;
  end if;
  insert into public.audit_logs (actor_id, action, target)
  values (v_uid, case when p_active then 'enable_account' else 'disable_account' end, p_user::text);
end;
$$;
