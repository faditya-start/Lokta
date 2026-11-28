// @vitest-environment node
// Requires the local Supabase stack with a fresh seed: `pnpm db:reset` before running.
import { loadEnv } from 'vite';
import { createLoktaClient } from '../lib/supabase';

const env = loadEnv('development', process.cwd(), 'VITE_');
const URL = process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';
/** Demo passwords follow the role (seed.sql): customer123, courier123, admin123, device123. */
const demoPassword = (email: string) => `${email.split(/[-@]/)[0]}123`;

const reachable = await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } })
  .then((r) => r.ok)
  .catch(() => false);

const newClient = () => createLoktaClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

describe.skipIf(!reachable || !KEY)('admin-managed accounts (local stack)', () => {
  it('a courier created by the admin can sign in, and a disabled one cannot', async () => {
    const admin = newClient();
    expect((await admin.auth.signInWithPassword({ email: 'admin@lokta.test', password: demoPassword('admin@lokta.test') })).error).toBeNull();

    const email = `kurir-${Date.now()}@lokta.test`;
    const created = await admin.rpc('admin_create_account', {
      p_email: email, p_password: 'kurir-baru-123', p_full_name: 'Kurir Integrasi', p_phone: '0812', p_role: 'courier',
    });
    expect(created.error).toBeNull();

    const courier = newClient();
    const first = await courier.auth.signInWithPassword({ email, password: 'kurir-baru-123' });
    expect(first.error).toBeNull();
    const profile = await courier.from('profiles').select('role, full_name').eq('id', first.data.user!.id).single();
    expect(profile.data).toEqual({ role: 'courier', full_name: 'Kurir Integrasi' });

    expect((await admin.rpc('admin_set_account_active', { p_user: created.data!, p_active: false })).error).toBeNull();
    const refused = await newClient().auth.signInWithPassword({ email, password: 'kurir-baru-123' });
    expect(refused.error).not.toBeNull();

    expect((await admin.rpc('admin_set_account_active', { p_user: created.data!, p_active: true })).error).toBeNull();
    const again = await newClient().auth.signInWithPassword({ email, password: 'kurir-baru-123' });
    expect(again.error).toBeNull();
  });
});
