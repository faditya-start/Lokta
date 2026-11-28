import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { LoktaApiError } from '../src/api/types';
import { setApi } from '../src/lib/apiInstance';

async function start(api: FakeLoktaApi) {
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
}

it('shows the login screen when signed out', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  await start(api);
  expect(await screen.findByRole('button', { name: 'Masuk' })).toBeTruthy();
});

it('signs in and lands on Home', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  await start(api);
  await fireEvent.changeText(await screen.findByLabelText('Email'), 'customer@lokta.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'lokta-demo-123');
  await fireEvent.press(screen.getByRole('button', { name: 'Masuk' }));
  expect(await screen.findByText('Halo, Daffa Aditya')).toBeTruthy();
});

it('shows a credential error and stays on login', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  api.failNext('signIn', 'invalid_credentials');
  await start(api);
  await fireEvent.changeText(await screen.findByLabelText('Email'), 'customer@lokta.test');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'nope-nope');
  await fireEvent.press(screen.getByRole('button', { name: 'Masuk' }));
  expect(await screen.findByText('Email atau password salah')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Masuk' })).toBeTruthy();
});

it('validates the registration form locally', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  await start(api);
  await fireEvent.press(await screen.findByText('Belum punya akun? Daftar'));
  await fireEvent.changeText(await screen.findByLabelText('Nama lengkap'), 'Kofipah');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'raya@test.local');
  await fireEvent.changeText(screen.getByLabelText('No. telepon'), '0812');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'rahasia123');
  await fireEvent.changeText(screen.getByLabelText('Konfirmasi password'), 'rahasia124');
  await fireEvent.press(screen.getByRole('button', { name: 'Daftar' }));
  expect(await screen.findByText('Konfirmasi password tidak sama')).toBeTruthy();
  expect(api.calls.some((c) => c.method === 'signUp')).toBe(false);
});

it('registers and lands on Home', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  await start(api);
  await fireEvent.press(await screen.findByText('Belum punya akun? Daftar'));
  await fireEvent.changeText(await screen.findByLabelText('Nama lengkap'), 'Kofipah Putri');
  await fireEvent.changeText(screen.getByLabelText('Email'), 'raya@test.local');
  await fireEvent.changeText(screen.getByLabelText('No. telepon'), '0812');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'rahasia123');
  await fireEvent.changeText(screen.getByLabelText('Konfirmasi password'), 'rahasia123');
  await fireEvent.press(screen.getByRole('button', { name: 'Daftar' }));
  expect(await screen.findByText('Halo, Kofipah Putri')).toBeTruthy();
});

it('returns to login when the session ends', async () => {
  const api = new FakeLoktaApi();
  await start(api);
  await screen.findByText('Halo, Daffa Aditya');
  await act(async () => api.emitAuth(null));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Masuk' })).toBeTruthy());
});

it('keeps the error type for unknown failures', () => {
  expect(new LoktaApiError('x').code).toBe('x');
});
