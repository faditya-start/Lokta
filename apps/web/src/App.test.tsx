import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { FakeDeviceApi } from './device/fakeApi';
import { makeBus } from './device/testBus';
import { DeviceApiError } from './device/types';
import { FakeAdminApi } from './admin/fakeApi';

async function signIn() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'device-1@lokta.test');
  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
}

it('shows the login form when signed out', () => {
  render(<App api={new FakeDeviceApi()} openChannel={makeBus().open} />);
  expect(screen.getByRole('heading', { name: 'Masuk ke LOKTA' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeInTheDocument();
});

it('signs in a device and shows its station', async () => {
  const api = new FakeDeviceApi();
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  expect(await screen.findByRole('heading', { name: 'MRT Fatmawati' })).toBeInTheDocument();
  expect(api.calls.map((c) => c.method).slice(0, 3)).toEqual(['signIn', 'currentRole', 'loadStation']);
});

it('rejects a customer account with the not-device message', async () => {
  const api = new FakeDeviceApi();
  api.role = 'customer';
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  expect(await screen.findByText('Akun ini tidak bisa dipakai di sini')).toBeInTheDocument();
  expect(api.calls.map((c) => c.method)).toContain('signOut');
});

it('shows the other-tab message when the station is already open', async () => {
  const bus = makeBus();
  const other = bus.open('lokta-station-6f1c2a40-0000-4000-8000-000000000001');
  other.onmessage = (e) => {
    if ((e.data as { t: string }).t === 'who') other.postMessage({ t: 'here' });
  };
  render(<App api={new FakeDeviceApi()} openChannel={bus.open} />);
  await signIn();
  expect(await screen.findByText('Stasiun ini sudah dibuka di tab lain')).toBeInTheDocument();
});

it('shows a credential error', async () => {
  const api = new FakeDeviceApi();
  api.failNext('signIn', new DeviceApiError('invalid_credentials'));
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  expect(await screen.findByText('Email atau password salah')).toBeInTheDocument();
});

it('returns to the login form when the session ends', async () => {
  const api = new FakeDeviceApi();
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  await screen.findByRole('heading', { name: 'MRT Fatmawati' });
  act(() => api.emitSignedOut());
  expect(await screen.findByRole('button', { name: 'Masuk' })).toBeInTheDocument();
});

it('leaves the simulator immediately on logout without waiting for the server', async () => {
  const api = new FakeDeviceApi();
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  await screen.findByRole('heading', { name: 'MRT Fatmawati' });
  api.signOut = () => new Promise<void>(() => {}); // server never answers
  await userEvent.setup().click(screen.getByRole('button', { name: 'Keluar' }));
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeInTheDocument();
});

it('an admin account opens the dashboard', async () => {
  const api = new FakeDeviceApi();
  api.role = 'admin';
  render(<App api={api} adminApi={new FakeAdminApi()} openChannel={makeBus().open} />);
  await signIn();
  expect(await screen.findByRole('heading', { name: 'Ringkasan' })).toBeInTheDocument();
  expect(api.calls.map((c) => c.method)).not.toContain('loadStation');
});

it('a courier account is refused', async () => {
  const api = new FakeDeviceApi();
  api.role = 'courier';
  render(<App api={api} openChannel={makeBus().open} />);
  await signIn();
  expect(await screen.findByText('Akun ini tidak bisa dipakai di sini')).toBeInTheDocument();
  expect(api.calls.map((c) => c.method)).toContain('signOut');
});
