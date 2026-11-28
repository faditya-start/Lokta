// @vitest-environment node
// Requires the local Supabase stack with a fresh seed: `pnpm db:reset` before running.
import { loadEnv } from 'vite';
import { createLoktaClient } from '../lib/supabase';
import { createSupabaseDeviceApi } from './supabaseApi';
import type { ChannelStatus, UnlockCommand } from './types';

const env = loadEnv('development', process.cwd(), 'VITE_');
const URL = process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
/** Demo passwords follow the role (seed.sql): customer123, courier123, admin123, device123. */
const demoPassword = (email: string) => `${email.split(/[-@]/)[0]}123`;

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

const newClient = () => createLoktaClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

describe.skipIf(!reachable || !KEY)('Supabase device API (local stack)', () => {
  it('device loads its station with explicit columns', async () => {
    const api = createSupabaseDeviceApi(newClient());
    await api.signIn('device-1@lokta.test', demoPassword('device-1@lokta.test'));
    const { station, compartments } = await api.loadStation();
    expect(station.name).toBe('MRT Fatmawati');
    expect(compartments).toHaveLength(16);
    expect(compartments[0]).toMatchObject({ number: 1, size: 'S' });
  });

  it('rejects a non-device account', async () => {
    const api = createSupabaseDeviceApi(newClient());
    await api.signIn('customer@lokta.test', demoPassword('customer@lokta.test'));
    await expect(api.loadStation()).rejects.toMatchObject({ code: 'not_device' });
  });

  it('maps wrong credentials to invalid_credentials', async () => {
    const api = createSupabaseDeviceApi(newClient());
    await expect(api.signIn('device-1@lokta.test', 'wrong-password')).rejects.toMatchObject({ code: 'invalid_credentials' });
  });

  it('redeems a customer QR at the right station and refuses it elsewhere', async () => {
    const customer = newClient();
    await customer.auth.signInWithPassword({ email: 'customer@lokta.test', password: demoPassword('customer@lokta.test') });
    const order = await customer.from('orders').select('id').eq('code', 'LKT000103').single();
    expect(order.error).toBeNull();
    const issued = await customer.rpc('issue_access_token', { p_order: order.data!.id });
    expect(issued.error).toBeNull();
    const token = (issued.data as { token: string }).token;

    const elsewhere = createSupabaseDeviceApi(newClient());
    await elsewhere.signIn('device-2@lokta.test', demoPassword('device-2@lokta.test'));
    await expect(elsewhere.redeemToken(token)).resolves.toEqual({ ok: false, code: 'wrong_station' });

    const here = createSupabaseDeviceApi(newClient());
    await here.signIn('device-1@lokta.test', demoPassword('device-1@lokta.test'));
    await expect(here.redeemToken(token)).resolves.toMatchObject({ ok: true, compartmentNumber: 1 });
    await expect(here.redeemToken('lk_not-a-real-token')).resolves.toEqual({ ok: false, code: 'invalid_token' });
  });

  it('receives an unlock command over realtime after a courier scans the kiosk QR', async () => {
    const device = createSupabaseDeviceApi(newClient());
    await device.signIn('device-1@lokta.test', demoPassword('device-1@lokta.test'));
    const { station } = await device.loadStation();

    let resolveCommand!: (c: UnlockCommand) => void;
    const received = new Promise<UnlockCommand>((resolve) => (resolveCommand = resolve));
    let unsubscribe = () => {};
    await new Promise<void>((resolve, reject) => {
      unsubscribe = device.subscribe(station.id, {
        // the previous test's pickup command can still arrive late on this new channel
        onCommand: (c) => {
          if (c.purpose === 'dropoff') resolveCommand(c);
        },
        onCompartment: () => {},
        onStatus: (s: ChannelStatus) => {
          if (s === 'SUBSCRIBED') resolve();
          else if (s !== 'CLOSED') reject(new Error(s));
        },
      });
    });

    const { nonce, shortCode } = await device.rotateNonce();
    expect(nonce).toMatch(/^[0-9a-f]{16}$/);
    expect(shortCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    const courier = newClient();
    await courier.auth.signInWithPassword({ email: 'courier@lokta.test', password: demoPassword('courier@lokta.test') });
    let r = await courier.rpc('request_unlock', { p_station: station.id, p_code: nonce });
    expect(r.error).toBeNull();
    // other suites (mobile integration) may leave more parcels at this station: pick one, as the app does
    const first = (r.data as { status: string; orders?: { id: string }[] }).orders?.[0];
    if ((r.data as { status: string }).status === 'choose_order' && first) {
      r = await courier.rpc('request_unlock', { p_station: station.id, p_code: nonce, p_order: first.id });
      expect(r.error).toBeNull();
    }

    const cmd = await Promise.race([
      received,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('no realtime command within 5 s')), 5000)),
    ]);
    expect(cmd.purpose).toBe('dropoff');
    expect(cmd.status).toBe('pending');

    const pending = await device.recentPendingCommands(station.id, 60_000);
    expect(pending.map((c) => c.id)).toContain(cmd.id);

    await device.report(cmd.compartment_id, 'door_open');
    await device.report(cmd.compartment_id, 'door_close');
    expect((await device.recentPendingCommands(station.id, 60_000)).map((c) => c.id)).not.toContain(cmd.id);

    await device.heartbeat(90, 150);
    unsubscribe();
    await device.signOut();
  }, 15_000);
});
