-- Row Level Security (PRD §12). All mutations of business tables go through RPCs.

create or replace function public.auth_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.current_station() returns uuid
language sql stable security definer set search_path = public as $$
  select station_id from public.profiles where id = auth.uid() and role = 'device'
$$;

grant execute on function public.auth_role(), public.current_station() to authenticated;

-- enable RLS everywhere
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'wallets', 'stations', 'compartments', 'orders', 'order_events', 'payments',
    'wallet_transactions', 'unlock_commands', 'compartment_events', 'anomalies', 'access_tokens',
    'notifications', 'push_tokens', 'promos', 'pricing_config', 'app_config', 'advisor_config', 'audit_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('revoke insert, update, delete on public.%I from authenticated', t);
  end loop;
end $$;

-- ---------- profiles ----------
revoke select on public.profiles from authenticated;
grant select (id, full_name, phone, address, avatar_url, role, station_id, language, created_at)
  on public.profiles to authenticated;
grant update (full_name, phone, address, avatar_url, language) on public.profiles to authenticated;

create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.auth_role() = 'admin');
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ---------- public reference data ----------
create policy stations_read on public.stations for select to authenticated using (true);
create policy compartments_read on public.compartments for select to authenticated using (true);
create policy pricing_read on public.pricing_config for select to authenticated using (true);
create policy app_config_read on public.app_config for select to authenticated using (true);
create policy advisor_config_read on public.advisor_config for select to authenticated using (true);
create policy promos_read on public.promos for select to authenticated
  using (valid_until is null or valid_until > now());

-- stations: hide QR secrets from everyone except the station's own device
revoke select on public.stations from authenticated;
grant select (id, name, type, address, lat, lng, is_online, battery_pct, solar_watt, last_heartbeat_at, created_at)
  on public.stations to authenticated;

-- ---------- orders & children ----------
create or replace function public.can_see_order(o public.orders) returns boolean
language sql stable security definer set search_path = public as $$
  select
    o.customer_id = auth.uid()
    or o.courier_id = auth.uid()
    or (public.auth_role() = 'courier' and o.courier_id is null and o.status in ('awaiting_dropoff', 'in_transit'))
    or public.auth_role() = 'admin'
    or (public.auth_role() = 'device' and o.station_id = public.current_station())
$$;
grant execute on function public.can_see_order(public.orders) to authenticated;

create policy orders_read on public.orders for select to authenticated
  using (public.can_see_order(orders));
create policy order_events_read on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and public.can_see_order(o)));
create policy payments_read on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.auth_role() = 'admin')));

-- ---------- own data ----------
create policy wallets_read on public.wallets for select to authenticated using (user_id = auth.uid());
create policy wallet_tx_read on public.wallet_transactions for select to authenticated using (user_id = auth.uid());

create policy notifications_read on public.notifications for select to authenticated using (user_id = auth.uid());
grant update (read_at) on public.notifications to authenticated;
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant insert, delete on public.push_tokens to authenticated;
create policy push_tokens_read on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_tokens_insert on public.push_tokens for insert to authenticated with check (user_id = auth.uid());
create policy push_tokens_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());

-- ---------- device / ops ----------
create policy unlock_commands_read on public.unlock_commands for select to authenticated
  using (actor_id = auth.uid() or public.auth_role() = 'admin' or station_id = public.current_station());
create policy compartment_events_read on public.compartment_events for select to authenticated
  using (
    public.auth_role() = 'admin'
    or exists (select 1 from public.compartments c where c.id = compartment_id and c.station_id = public.current_station())
  );
create policy anomalies_read on public.anomalies for select to authenticated
  using (public.auth_role() = 'admin' or station_id = public.current_station());
create policy audit_logs_read on public.audit_logs for select to authenticated
  using (public.auth_role() = 'admin');
-- access_tokens: no select policy (only RPCs read it)
