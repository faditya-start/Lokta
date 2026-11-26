-- Paying the overdue storage fee (PRD §6.3a) and cancelling unpaid orders.

alter table public.payments
  add column kind text not null default 'order' check (kind in ('order', 'overdue'));

create or replace function public.pay_overdue(p_order uuid, p_method public.payment_method, p_pin_ticket text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_order public.orders;
  v_due jsonb;
  v_amount int;
  v_blocks int;
  v_block_hours int;
  v_balance int;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.customer_id is distinct from v_uid then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_order.status not in ('ready_for_pickup', 'overdue') then
    raise exception 'invalid_status' using errcode = 'P0001';
  end if;

  v_due := public.overdue_due(v_order);
  v_amount := (v_due ->> 'amount_due')::int;
  v_blocks := (v_due ->> 'blocks_due')::int;
  if v_amount = 0 then raise exception 'nothing_due' using errcode = 'P0001'; end if;

  if p_method = 'lokta_credit' then
    perform public._consume_pin_ticket(p_pin_ticket);
    select balance into v_balance from public.wallets where user_id = v_uid for update;
    if v_balance < v_amount then raise exception 'insufficient_balance' using errcode = 'P0001'; end if;
    update public.wallets set balance = balance - v_amount where user_id = v_uid;
    insert into public.wallet_transactions (user_id, amount, kind, order_id) values (v_uid, -v_amount, 'payment', v_order.id);
  end if;

  insert into public.payments (order_id, method, amount, status, kind) values (v_order.id, p_method, v_amount, 'success', 'overdue');

  select overdue_block_hours into v_block_hours from public.app_config;
  -- pay through the end of the block now running; bump the version so every earlier QR stops working
  update public.orders set
    overdue_paid_until = (v_due ->> 'window_end')::timestamptz + make_interval(hours => v_blocks * v_block_hours),
    status = 'ready_for_pickup',
    access_version = access_version + 1
  where id = v_order.id
  returning * into v_order;

  insert into public.order_events (order_id, status, description)
  values (v_order.id, 'ready_for_pickup', 'Biaya penyimpanan tambahan dibayar');
  perform public._notify(v_uid, 'overdue_paid', 'QR baru tersedia',
                         'Buka aplikasi untuk menampilkan QR baru order ' || v_order.code,
                         jsonb_build_object('order_id', v_order.id));

  return jsonb_build_object('amount', v_amount, 'window_end', public.access_window_end(v_order),
                            'access_version', v_order.access_version);
end;
$$;

create or replace function public.cancel_order(p_order uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare v_order public.orders;
begin
  select * into v_order from public.orders where id = p_order for update;
  if not found or v_order.customer_id is distinct from auth.uid() then
    raise exception 'forbidden' using errcode = 'P0001';
  end if;
  if v_order.status <> 'pending_payment' then raise exception 'invalid_status' using errcode = 'P0001'; end if;

  update public.orders set status = 'cancelled' where id = v_order.id returning * into v_order;
  update public.compartments set status = 'available' where id = v_order.compartment_id and status = 'reserved';
  insert into public.order_events (order_id, status, description) values (v_order.id, 'cancelled', 'Order cancelled by customer');
  return v_order;
end;
$$;

revoke execute on function public.pay_overdue(uuid, public.payment_method, text), public.cancel_order(uuid) from public, anon;
grant execute on function public.pay_overdue(uuid, public.payment_method, text), public.cancel_order(uuid) to authenticated;
