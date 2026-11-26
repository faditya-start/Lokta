-- LOKTA core schema (PRD §10)
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_cron;

-- ---------- enums ----------
create type public.user_role as enum ('customer', 'courier', 'admin', 'device');
create type public.order_status as enum (
  'pending_payment', 'awaiting_dropoff', 'in_transit', 'ready_for_pickup',
  'picked_up', 'completed', 'expired', 'cancelled', 'overdue'
);
create type public.compartment_size as enum ('S', 'M', 'L');
create type public.compartment_status as enum ('available', 'reserved', 'occupied', 'maintenance');
create type public.door_state as enum ('locked', 'open');
create type public.payment_method as enum ('lokta_credit', 'dana', 'gopay', 'shopeepay');
create type public.payment_status as enum ('pending', 'success', 'failed');
create type public.unlock_status as enum ('pending', 'executed', 'failed');
create type public.anomaly_type as enum ('forced_open', 'sensor_error', 'offline', 'low_battery', 'door_left_open', 'overheat');
create type public.severity as enum ('low', 'medium', 'high');

-- ---------- stations & compartments ----------
create table public.stations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('mrt', 'krl', 'lrt', 'apartment', 'office', 'campus')),
  address text,
  lat double precision not null,
  lng double precision not null,
  is_online boolean not null default false,
  battery_pct int check (battery_pct between 0 and 100),
  solar_watt int,
  last_heartbeat_at timestamptz,
  current_nonce text,
  current_short_code char(6),
  nonce_expires_at timestamptz,
  prev_nonce text,
  prev_short_code char(6),
  prev_nonce_expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.compartments (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations on delete cascade,
  number int not null,
  size public.compartment_size not null,
  status public.compartment_status not null default 'available',
  door_state public.door_state not null default 'locked',
  has_parcel boolean not null default false,
  temperature_c numeric(4, 1),
  unique (station_id, number)
);
create index on public.compartments (station_id, size, status);

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text,
  phone text,
  address text,
  avatar_url text,
  role public.user_role not null default 'customer',
  station_id uuid references public.stations on delete set null,
  pin_hash text,
  language text not null default 'id' check (language in ('id', 'en')),
  created_at timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles on delete cascade,
  balance int not null default 0 check (balance >= 0)
);

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'phone');
  insert into public.wallets (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- orders ----------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_id uuid not null references public.profiles,
  courier_id uuid references public.profiles,
  station_id uuid not null references public.stations,
  compartment_id uuid references public.compartments,
  package_ref text,
  source text not null default 'app' check (source in ('app', 'ecommerce')),
  shop_name text,
  items jsonb not null default '[]',
  size public.compartment_size not null,
  pickup_window tstzrange,
  status public.order_status not null default 'pending_payment',
  base_price int not null default 0,
  service_fee int not null default 0,
  discount int not null default 0,
  total int not null default 0,
  promo_code text,
  reserved_until timestamptz,
  paid_at timestamptz,
  ready_at timestamptz,
  picked_up_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.orders (customer_id, status);
create index on public.orders (station_id, status);
create index on public.orders (compartment_id) where status not in ('completed', 'expired', 'cancelled');

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  status public.order_status not null,
  description text,
  location text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);
create index on public.order_events (order_id, created_at);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  method public.payment_method not null,
  amount int not null,
  status public.payment_status not null,
  created_at timestamptz not null default now()
);

create table public.wallet_transactions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount int not null,
  kind text not null check (kind in ('topup', 'payment', 'refund')),
  order_id uuid references public.orders,
  created_at timestamptz not null default now()
);

-- ---------- device / locker ----------
create table public.unlock_commands (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations on delete cascade,
  compartment_id uuid not null references public.compartments on delete cascade,
  order_id uuid references public.orders,
  actor_id uuid not null references public.profiles,
  purpose text not null check (purpose in ('dropoff', 'pickup', 'admin')),
  reason text,
  status public.unlock_status not null default 'pending',
  created_at timestamptz not null default now(),
  executed_at timestamptz
);
create index on public.unlock_commands (station_id, status);

create table public.compartment_events (
  id bigint generated always as identity primary key,
  compartment_id uuid not null references public.compartments on delete cascade,
  type text not null check (type in ('door_open', 'door_close', 'parcel_in', 'parcel_out', 'temp')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.compartment_events (compartment_id, created_at);

create table public.anomalies (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations on delete cascade,
  compartment_id uuid references public.compartments on delete cascade,
  type public.anomaly_type not null,
  severity public.severity not null default 'medium',
  note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references public.profiles
);
create index on public.anomalies (station_id, created_at);

create table public.access_tokens (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  used_at timestamptz
);

-- ---------- notifications ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  type text not null,
  title text not null,
  body text,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

create table public.push_tokens (
  user_id uuid not null references public.profiles on delete cascade,
  token text not null,
  primary key (user_id, token)
);

-- ---------- config ----------
create table public.promos (
  code text primary key,
  kind text not null check (kind in ('percent', 'fixed')),
  value int not null check (value > 0),
  valid_until timestamptz,
  quota int
);

create table public.pricing_config (
  size public.compartment_size primary key,
  base_price int not null
);

create table public.app_config (
  id boolean primary key default true check (id),
  service_fee int not null,
  free_storage_hours int not null,
  reservation_hold_min int not null,
  overdue_fee int not null,
  overdue_block_hours int not null
);

create table public.advisor_config (
  id boolean primary key default true check (id),
  w_distance numeric not null,
  w_availability numeric not null,
  w_security numeric not null,
  radius_km numeric not null
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles,
  action text not null,
  target text,
  reason text,
  created_at timestamptz not null default now()
);

insert into public.pricing_config (size, base_price) values ('S', 5000), ('M', 8000), ('L', 12000);
insert into public.app_config (service_fee, free_storage_hours, reservation_hold_min, overdue_fee, overdue_block_hours)
values (2000, 24, 15, 2000, 12);
insert into public.advisor_config (w_distance, w_availability, w_security, radius_km)
values (0.45, 0.35, 0.20, 5);
