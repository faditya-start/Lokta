import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';
import { rememberRole } from '../src/lib/lastRole';

function withRole(role: 'customer' | 'courier' | 'admin' | 'device') {
  const api = new FakeLoktaApi();
  api.profile.role = role;
  setApi(api);
  return api;
}

it('a courier lands on the courier tasks, not the customer home', async () => {
  withRole('courier');
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByLabelText('Tugas')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Kirim Paket' })).toBeNull();
  expect(screen).toHavePathname('/tasks');
});

it('a customer never sees the courier tabs', async () => {
  withRole('customer');
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Halo, Daffa Aditya')).toBeTruthy();
  expect(screen.queryByLabelText('Tugas')).toBeNull();
});

it('a customer opening a courier route is sent home', async () => {
  withRole('customer');
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('Halo, Daffa Aditya')).toBeTruthy();
});

it('device accounts are refused in the app', async () => {
  const api = withRole('device');
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Akun ini tidak bisa dipakai di aplikasi')).toBeTruthy();
  // a locker account belongs in the web simulator: say where, not just no
  expect(screen.getByText('Akun loker dipakai di simulator web di laptop: jalankan pnpm dev:web, lalu buka http://localhost:5173')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Keluar' }));
  expect(await screen.findByRole('button', { name: 'Masuk' })).toBeTruthy();
  expect(api.calls.some((c) => c.method === 'signOut')).toBe(true);
});

it('remembers the role on this device, and forgets it on logout', async () => {
  withRole('courier');
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByLabelText('Tugas')).toBeTruthy();
  expect(JSON.parse(globalThis.localStorage.getItem('lokta.lastRole')!)).toEqual({ userId: 'ac000000-0000-4000-8000-000000000001', role: 'courier' });
  await fireEvent.press(screen.getByLabelText('Profil'));
  await fireEvent.press(await screen.findByRole('button', { name: 'Keluar' }));
  expect(await screen.findByRole('button', { name: 'Masuk' })).toBeTruthy();
  expect(globalThis.localStorage.getItem('lokta.lastRole')).toBeNull();
});

it('offline cold start routes by the last role seen on this device', async () => {
  rememberRole('ac000000-0000-4000-8000-000000000001', 'courier');
  const api = new FakeLoktaApi();
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByLabelText('Tugas')).toBeTruthy();
});

it('the remembered role belongs to one user only', async () => {
  rememberRole('another-user', 'courier');
  const api = new FakeLoktaApi();
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByLabelText('Beranda')).toBeTruthy();
  expect(screen.queryByLabelText('Tugas')).toBeNull();
});
