// @vitest-environment node
// Requires the local Supabase stack with a fresh seed: `pnpm db:reset` before running.
import { loadEnv } from 'vite';
import { createSupabaseDeviceApi } from '../device/supabaseApi';
import { createLoktaClient } from '../lib/supabase';
import { createSupabaseShopApi } from './shopApi';
import { ShopApiError } from './types';

const env = loadEnv('development', process.cwd(), 'VITE_');
const URL = process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
/** Demo passwords follow the role (seed.sql): customer123, courier123, admin123, device123. */
const demoPassword = (email: string) => `${email.split(/[-@]/)[0]}123`;

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

const newClient = () => createLoktaClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

describe.skipIf(!reachable || !KEY)('sample shop (local stack)', () => {
  it('a customer checks out to a station and the parcel travels towards it', async () => {
    // the seed's stations go offline 45 s after a reset; a heartbeat keeps MRT Fatmawati online
    const device = createSupabaseDeviceApi(newClient());
    await device.signIn('device-1@lokta.test', demoPassword('device-1@lokta.test'));
    await device.heartbeat(90, 150);

    const shop = createSupabaseShopApi(newClient());
    await shop.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
    expect(await shop.currentRole()).toBe('customer');

    const fatmawati = (await shop.stations('S')).find((s) => s.name === 'MRT Fatmawati')!;
    const order = await shop.checkout({
      stationId: fatmawati.stationId, size: 'S', packageRef: 'TOKO-INTEG',
      items: [{ productId: 'buku', name: 'Buku Catatan A5', price: 25000, qty: 1 }],
    });
    expect(order.code).toMatch(/^LKT\d{6}$/);
    expect(await shop.journey(order.orderId)).toEqual([expect.objectContaining({ label: 'Gudang Penjual, BSD City' })]);

    expect(await shop.advance(order.orderId)).toEqual({ label: 'Pusat Sortir, Tangerang', status: 'in_transit' });
    await shop.advance(order.orderId);
    expect((await shop.advance(order.orderId)).label).toBe('Menuju MRT Fatmawati');
    await expect(shop.advance(order.orderId)).rejects.toEqual(new ShopApiError('journey_complete'));
    expect(await shop.journey(order.orderId)).toHaveLength(4);
  });
});
