import { act, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

/** LKT000102 travelling to MRT Fatmawati, two waypoints on the way. */
function inTransit() {
  const api = new FakeLoktaApi();
  api.order('LKT000102').station = { id: 'st-fatmawati', name: 'MRT Fatmawati' };
  api.waypoints.set('o-LKT000102', [
    { label: 'Gudang Penjual, BSD City', lat: -6.3017, lng: 106.6527, at: '2026-11-27T01:00:00Z' },
    { label: 'Transit Hub, Jakarta Selatan', lat: -6.2615, lng: 106.8106, at: '2026-11-27T02:00:00Z' },
  ]);
  setApi(api);
  return api;
}

it('shows the route, the courier and an arrival estimate', async () => {
  const api = inTransit();
  // ~5.2 km north of the station
  api.courierPositions.set('o-LKT000102', { lat: -6.2457, lng: 106.79295, updated_at: new Date().toISOString() });
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000102' });
  expect(await screen.findByText('Lacak paket')).toBeTruthy();
  expect(await screen.findByText('Kurir ±13 menit lagi ke MRT Fatmawati')).toBeTruthy();
  expect(screen.getAllByText('Gudang Penjual, BSD City').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Transit Hub, Jakarta Selatan').length).toBeGreaterThan(0);
  expect(screen.getByLabelText('Peta rute paket')).toBeTruthy();
});

it('without a courier position, says so and gives no estimate', async () => {
  inTransit();
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000102' });
  expect(await screen.findByText('Posisi kurir belum tersedia')).toBeTruthy();
  expect(screen.queryByText(/menit lagi/)).toBeNull();
});

it('a parcel in the locker shows the locker temperature instead', async () => {
  const api = new FakeLoktaApi();
  api.lockerTemperatures.set('o-LKT000103', 30.5);
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000103' });
  expect(await screen.findByText('Suhu loker #1: 30,5 °C')).toBeTruthy();
  expect(screen.queryByText('Lacak paket')).toBeNull();
});

it('refreshes when the order changes', async () => {
  const api = inTransit();
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000102' });
  await screen.findByText('Lacak paket');
  const before = api.calls.filter((c) => c.method === 'orderTracking').length;
  await act(async () => api.emitOrderChange('o-LKT000102'));
  await waitFor(() => expect(api.calls.filter((c) => c.method === 'orderTracking').length).toBeGreaterThan(before));
});

it('a tracking failure keeps the order detail usable', async () => {
  const api = inTransit();
  api.failNext('orderTracking', 'network');
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000102' });
  expect(await screen.findByText('Tidak ada koneksi internet')).toBeTruthy();
  expect(screen.getByText('LKT000102')).toBeTruthy();
});
