-- PIN lockout + single-use PIN tickets (PRD AUTH-5; deferred from the Plan 1 review).
-- verify_pin never raises for a wrong PIN, so the failed-attempt counter is actually persisted;
-- payments and PIN changes then present the ticket it returns.

alter table public.profiles
  add column pin_failed_attempts int not null default 0,
  add column pin_locked_until timestamptz;
-- new columns are not in the column grants of 20261126000003_rls.sql, so clients cannot read them

create table public.pin_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  ticket_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz
);
alter table public.pin_tickets enable row level security;
revoke all on public.pin_tickets from anon, authenticated;

create or replace function public.verify_pin(p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_ticket text;
  v_expires timestamptz := now() + interval '2 minutes';
  v_attempts int;
begin
  if v_uid is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  select * into v_profile from public.profiles where id = v_uid for update;

  if v_profile.pin_locked_until is not null and v_profile.pin_locked_until > now() then
    return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', v_profile.pin_locked_until);
  end if;
  if v_profile.pin_hash is null then
    return jsonb_build_object('ok', false, 'error', 'pin_not_set');
  end if;

  if p_pin is null or crypt(p_pin, v_profile.pin_hash) <> v_profile.pin_hash then
    v_attempts := v_profile.pin_failed_attempts + 1;
    if v_attempts >= 5 then
      update public.profiles set pin_failed_attempts = 0, pin_locked_until = now() + interval '15 minutes' where id = v_uid;
      return jsonb_build_object('ok', false, 'error', 'pin_locked', 'locked_until', now() + interval '15 minutes');
    end if;
    update public.profiles set pin_failed_attempts = v_attempts where id = v_uid;
    return jsonb_build_object('ok', false, 'error', 'invalid_pin', 'attempts_left', 5 - v_attempts);
  end if;

  update public.profiles set pin_failed_attempts = 0, pin_locked_until = null where id = v_uid;
  v_ticket := encode(gen_random_bytes(16), 'hex');
  insert into public.pin_tickets (user_id, ticket_hash, expires_at)
  values (v_uid, encode(digest(v_ticket, 'sha256'), 'hex'), v_expires);
  return jsonb_build_object('ok', true, 'ticket', v_ticket, 'expires_at', v_expires);
end;
$$;

create or replace function public._consume_pin_ticket(p_ticket text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.pin_tickets set used_at = now()
  where ticket_hash = encode(digest(coalesce(p_ticket, ''), 'sha256'), 'hex')
    and user_id = auth.uid() and used_at is null and expires_at > now();
  if not found then raise exception 'invalid_pin_ticket' using errcode = 'P0001'; end if;
end;
$$;

-- pay_order: same as 20261126000007_review_fixes.sql, but LOKTA Credit needs a PIN ticket
drop function public.pay_order(uuid, public.payment_method, text);
create function public.pay_order(p_order uuid, p_method public.payment_method, p_pin_ticket text default null)
returns public.orders
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_balance int;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.customer_id is distinct from v_uid then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_order.status <> 'pending_payment' then raise exception 'invalid_status' using errcode = 'P0001'; end if;
  -- the cron job expire_reservations() persists the expiry; raising here rolls back any write
  if v_order.reserved_until <= now() then raise exception 'reservation_expired' using errcode = 'P0001'; end if;

  if v_order.promo_code is not null then
    update public.promos set quota = quota - 1
    where code = v_order.promo_code and quota is not null and quota > 0;
    if not found and exists (select 1 from public.promos where code = v_order.promo_code and quota is not null) then
      raise exception 'promo_exhausted' using errcode = 'P0001';
    end if;
  end if;

  if p_method = 'lokta_credit' then
    perform public._consume_pin_ticket(p_pin_ticket);
    select balance into v_balance from public.wallets where user_id = v_uid for update;
    if v_balance < v_order.total then raise exception 'insufficient_balance' using errcode = 'P0001'; end if;
    update public.wallets set balance = balance - v_order.total where user_id = v_uid;
    insert into public.wallet_transactions (user_id, amount, kind, order_id)
    values (v_uid, -v_order.total, 'payment', v_order.id);
  end if;

  insert into public.payments (order_id, method, amount, status) values (v_order.id, p_method, v_order.total, 'success');

  update public.orders set status = 'awaiting_dropoff', paid_at = now() where id = v_order.id returning * into v_order;
  insert into public.order_events (order_id, status, description)
  values (v_order.id, 'awaiting_dropoff', 'Payment received, waiting for courier drop-off');
  perform public._notify(v_uid, 'payment_success', 'Payment successful!',
                         'Order ' || v_order.code || ' has been paid.', jsonb_build_object('order_id', v_order.id));
  return v_order;
end;
$$;

-- set_pin: changing an existing PIN needs a ticket from the current one
drop function public.set_pin(text, text);
create function public.set_pin(p_pin text, p_pin_ticket text default null) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_hash text;
begin
  if v_uid is null then raise exception 'forbidden' using errcode = 'P0001'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then
    raise exception 'invalid_pin_format' using errcode = 'P0001';
  end if;
  select pin_hash into v_hash from public.profiles where id = v_uid;
  if v_hash is not null then
    perform public._consume_pin_ticket(p_pin_ticket);
  end if;
  update public.profiles set pin_hash = crypt(p_pin, gen_salt('bf', 10)), pin_failed_attempts = 0, pin_locked_until = null
  where id = v_uid;
end;
$$;

revoke execute on function public._consume_pin_ticket(text) from public, anon, authenticated;
revoke execute on function public.verify_pin(text), public.pay_order(uuid, public.payment_method, text),
  public.set_pin(text, text) from public, anon;
grant execute on function public.verify_pin(text), public.pay_order(uuid, public.payment_method, text),
  public.set_pin(text, text) to authenticated;
