/**
 * @jest-environment node
 */
// Requires the local Supabase stack with a fresh seed (`pnpm db:reset`).
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';
import { createSupabaseLoktaApi } from '../../src/api/supabaseApi';

const URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
/** Demo passwords follow the role (seed.sql): customer123, courier123, admin123, device123. */
const demoPassword = (email: string) => `${email.split(/[-@]/)[0]}123`;

const newApi = () =>
  createSupabaseLoktaApi(createClient<Database>(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } }));

let reachable = false;
beforeAll(async () => {
  reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } }).then((r) => r.ok).catch(() => false);
});

const live = (name: string, fn: () => Promise<void>) =>
  it(name, async () => {
    if (!reachable || !KEY) return; // stack not running: skip quietly
    await fn();
  }, 20_000);

live('customer reads profile, balance and stations', async () => {
  const api = newApi();
  await api.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
  expect((await api.getProfile()).full_name).toBe('Daffa Aditya');
  expect(await api.getBalance()).toBe(150000);
  const stations = await api.stationOptions('S');
  expect(stations).toHaveLength(8);
  expect(stations[0]).toHaveProperty('availableOfSize');
});

live('books and pays an order with a PIN ticket', async () => {
  const api = newApi();
  await api.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
  const before = await api.getBalance();
  const station = (await api.stationOptions('M')).find((s) => s.name === 'MRT Fatmawati')!;
  const order = await api.createOrder({ stationId: station.stationId, size: 'M', packageRef: 'RESI-MOBILE-1' });
  const pin = await api.verifyPin('123456');
  if (!pin.ok) throw new Error('pin rejected');
  await api.payOrder(order.id, 'lokta_credit', pin.ticket);
  expect(await api.getBalance()).toBe(before - order.total);
  const listed = (await api.listOrders()).find((o) => o.id === order.id)!;
  expect(listed.station.name).toBe('MRT Fatmawati');
  expect(listed.status).toBe('awaiting_dropoff');
});

live('issues an access QR and reads the access state', async () => {
  const api = newApi();
  await api.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
  const ready = (await api.listOrders()).find((o) => o.code === 'LKT000103')!;
  expect((await api.accessState(ready.id)).overdue).toBe(false);
  expect((await api.issueAccessToken(ready.id)).qr).toMatch(/^LOKTA:A:lk_/);
  expect((await api.orderEvents(ready.id)).length).toBeGreaterThan(0);
});

live('maps wrong credentials and business errors to codes', async () => {
  const api = newApi();
  await expect(api.signIn('customer@lokta.test', 'wrong-password')).rejects.toMatchObject({ code: 'invalid_credentials' });
  await api.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
  const station = (await api.stationOptions('L')).find((s) => s.name === 'MRT Fatmawati')!;
  const order = await api.createOrder({ stationId: station.stationId, size: 'L', packageRef: 'RESI-MOBILE-2' });
  await expect(api.payOrder(order.id, 'lokta_credit', 'not-a-ticket')).rejects.toMatchObject({ code: 'invalid_pin_ticket' });
  await api.cancelOrder(order.id);
});

live('courier lists tasks and picks up a parcel the customer then sees in transit', async () => {
  const courier = newApi();
  await courier.signIn('courier@lokta.test', demoPassword('courier@lokta.test'));
  const tasks = await courier.courierTasks();
  const task = tasks.find((t) => t.code === 'LKT000101')!;
  expect(task.station.name).toBe('MRT Fatmawati');
  expect(typeof task.station.lat).toBe('number');
  await courier.courierPickup(task.id);

  const customer = newApi();
  await customer.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
  expect((await customer.listOrders()).find((o) => o.code === 'LKT000101')!.status).toBe('in_transit');
  expect((await courier.courierHistory()).every((o) => o.status !== 'awaiting_dropoff')).toBe(true);
});
