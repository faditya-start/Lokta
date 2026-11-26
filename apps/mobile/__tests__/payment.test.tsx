import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

async function typePin(pin: string) {
  for (const d of pin) await fireEvent.press(screen.getByRole('button', { name: d }));
}

it('books a locker with a promo and pays with LOKTA Credit', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/send/st-fatmawati?size=M' });
  await fireEvent.changeText(await screen.findByLabelText('Nomor resi / Package ID'), 'RESI-777');
  await fireEvent.changeText(screen.getByLabelText('Kode promo'), 'LOKTA20');
  await fireEvent.press(screen.getByRole('button', { name: 'Terapkan' }));
  expect(await screen.findByText('-Rp1.600')).toBeTruthy();
  expect(screen.getByText('Rp8.400')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Lanjut ke Pembayaran' }));

  const payNow = await screen.findByRole('button', { name: 'Bayar Sekarang' });
  await waitFor(() => expect(payNow).toBeEnabled()); // enabled once the order has loaded
  await fireEvent.press(payNow);
  await screen.findByText('Masukkan PIN LOKTA Credit');
  await typePin('123456');
  expect(await screen.findByText('Pembayaran Berhasil!')).toBeTruthy();
  expect(api.balance).toBe(150000 - 8400);
});

it('blocks payment once the reservation expired and offers to book again', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'OLD-1' });
  api.order(order.id).reserved_until = new Date(Date.now() - 1000).toISOString();
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  expect(await screen.findByText('Waktu pembayaran habis')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Bayar Sekarang' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Pesan ulang' })).toBeTruthy();
});

it('offers a top-up when the balance is too low', async () => {
  const api = new FakeLoktaApi();
  api.balance = 1000;
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'LOW-1' });
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Isi Saldo' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Rp50.000' }));
  await waitFor(() => expect(api.balance).toBe(51000));
  await fireEvent.press(screen.getByRole('button', { name: 'Bayar Sekarang' }));
  await typePin('123456');
  expect(await screen.findByText('Pembayaran Berhasil!')).toBeTruthy();
});

it('pays with an e-wallet without a PIN', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'EW-1' });
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Dana' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Bayar Sekarang' }));
  expect(await screen.findByText('Mengalihkan ke Dana…')).toBeTruthy();
  expect(await screen.findByText('Pembayaran Berhasil!', {}, { timeout: 5000 })).toBeTruthy();
  expect(api.calls.filter((c) => c.method === 'verifyPin')).toHaveLength(0);
});

it('cancels an unpaid order', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'CX-1' });
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'Batalkan' }));
  await waitFor(() => expect(api.order(order.id).status).toBe('cancelled'));
});

it('disables payment the moment the reservation countdown reaches zero', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'TICK-1' });
  api.order(order.id).reserved_until = new Date(Date.now() + 1500).toISOString();
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  const payNow = await screen.findByRole('button', { name: 'Bayar Sekarang' });
  await waitFor(() => expect(payNow).toBeEnabled());
  expect(await screen.findByText('Waktu pembayaran habis', {}, { timeout: 5000 })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Bayar Sekarang' })).toBeDisabled();
});

it('a double tap on Bayar Sekarang pays once', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  const order = await api.createOrder({ stationId: 'st-fatmawati', size: 'S', packageRef: 'DBL-1' });
  await renderRouter('./src/app', { initialUrl: `/pay/${order.id}` });
  await fireEvent.press(await screen.findByRole('button', { name: 'GoPay' }));
  const payNow = screen.getByRole('button', { name: 'Bayar Sekarang' });
  await waitFor(() => expect(payNow).toBeEnabled());
  await fireEvent.press(payNow);
  await fireEvent.press(payNow);
  expect(await screen.findByText('Pembayaran Berhasil!', {}, { timeout: 5000 })).toBeTruthy();
  expect(api.calls.filter((c) => c.method === 'payOrder')).toHaveLength(1);
});
