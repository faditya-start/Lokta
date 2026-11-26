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
  await qrCache.clear('o-LKT000103');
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

it('says the parcel was collected for a completed order', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/qr/o-LKT000105' });
  expect(await screen.findByText('Paket sudah diambil')).toBeTruthy();
});
