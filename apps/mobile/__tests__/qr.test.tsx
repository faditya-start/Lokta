import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { qrCache } from '../src/features/access/qrCache';
import { shareQr } from '../src/features/access/shareQr';
import { setApi } from '../src/lib/apiInstance';

jest.mock('../src/features/access/shareQr', () => ({ shareQr: jest.fn(async () => {}), canShareQr: true }));

async function typePin(pin: string) {
  for (const d of pin) await fireEvent.press(screen.getByRole('button', { name: d }));
}

beforeEach(async () => {
  await qrCache.clearAll();
});

it('shows the access QR for a ready parcel and shares it', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect(await screen.findByText('Paket Anda siap diambil!')).toBeTruthy();
  const qr = await screen.findByTestId('access-qr');
  expect(qr.props.children).toMatch(/^LOKTA:A:lk_/);
  await fireEvent.press(screen.getByRole('button', { name: 'Bagikan' }));
  expect(shareQr).toHaveBeenCalled();
});

it('overdue parcel: pay the storage fee, then a new QR appears', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect(await screen.findByText('Biaya penyimpanan tambahan belum dibayar')).toBeTruthy();
  expect(screen.queryByTestId('access-qr')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Bayar Rp2.000' }));

  const payNow = await screen.findByRole('button', { name: 'Bayar Sekarang' });
  await waitFor(() => expect(payNow).toBeEnabled());
  await fireEvent.press(payNow);
  await typePin('123456');

  expect(await screen.findByText('QR baru tersedia')).toBeTruthy();
  expect((await screen.findByTestId('access-qr')).props.children).toMatch(/^LOKTA:A:lk_/);
  expect(api.balance).toBe(148000);
  expect(api.accessVersions.get('o-LKT000103')).toBe(2);
});

const USER = 'ac000000-0000-4000-8000-000000000001';
const savedToken = () => ({
  token: 'lk_saved', qr: 'LOKTA:A:lk_saved', expires_at: new Date(Date.now() + 3600_000).toISOString(), access_version: 1,
});

it('shows the saved QR with the device-copy label when offline', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save('o-LKT000103', { token: savedToken(), userId: USER, code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1 });
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect((await screen.findByTestId('access-qr')).props.children).toBe('LOKTA:A:lk_saved');
  expect(screen.getByText('Ditampilkan dari penyimpanan perangkat')).toBeTruthy();
});

it('shows an error with retry — not a saved QR — when the server refuses', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save('o-LKT000103', { token: savedToken(), userId: USER, code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1 });
  api.failNext('accessState', 'forbidden');
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect(await screen.findByText('Akses ditolak')).toBeTruthy();
  expect(screen.queryByTestId('access-qr')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Coba lagi' }));
  expect(await screen.findByTestId('access-qr')).toBeTruthy();
});

it('never shows another user’s saved QR', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save('o-LKT000103', { token: savedToken(), userId: 'someone-else', code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1 });
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect(await screen.findByText(/Tidak ada koneksi dan belum ada QR tersimpan/)).toBeTruthy();
  expect(screen.queryByTestId('access-qr')).toBeNull();
});

it('asks to reconnect when the saved QR is out of date and renewing fails', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save('o-LKT000103', { token: savedToken(), userId: USER, code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1 });
  api.accessVersions.set('o-LKT000103', 2);
  api.failNext('issueAccessToken', 'network');
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  expect(await screen.findByText('QR tersimpan sudah tidak berlaku. Sambungkan internet untuk mendapatkan QR baru.')).toBeTruthy();
  expect(screen.queryByTestId('access-qr')).toBeNull();
});

it('overdue: a lost payment response is treated as paid and goes to the QR', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/overdue/o-LKT000103' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Dana' }));
  // the first attempt reached the server but its answer was lost: the retry is told nothing is due
  await api.payOverdue('o-LKT000103', 'dana');
  const payNow = screen.getByRole('button', { name: 'Bayar Sekarang' });
  await waitFor(() => expect(payNow).toBeEnabled());
  await fireEvent.press(payNow);
  expect(await screen.findByText('Paket Anda siap diambil!', {}, { timeout: 8000 })).toBeTruthy();
});

it('overdue: offers a top-up when LOKTA Credit is too low', async () => {
  const api = new FakeLoktaApi();
  api.balance = 500;
  api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/overdue/o-LKT000103' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Isi Saldo' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Rp50.000' }));
  await waitFor(() => expect(api.balance).toBe(50500));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Bayar Sekarang' })).toBeEnabled());
});

it('overdue: the amount is fetched fresh, not from an old cache', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000103' });
  await screen.findByRole('button', { name: 'Bayar Rp2.000' });
  api.order('LKT000103').ready_at = new Date(Date.now() - 37 * 3600_000).toISOString(); // a new block started
  await fireEvent.press(screen.getByRole('button', { name: 'Bayar Rp2.000' }));
  expect(await screen.findAllByText('Rp4.000')).toBeTruthy();
});

it('says the parcel was collected for a completed order', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000105' });
  expect(await screen.findByText('Paket sudah diambil')).toBeTruthy();
});
