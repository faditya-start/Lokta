import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

function courier() {
  const api = new FakeLoktaApi();
  api.profile.role = 'courier';
  setApi(api);
  return api;
}

afterEach(() => jest.restoreAllMocks());

it('lists tasks per station and marks a seller pickup', async () => {
  const api = courier();
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('MRT Fatmawati')).toBeTruthy();
  expect(screen.getByText('LKT000101')).toBeTruthy();
  expect(screen.getByText('1 paket · 1 M')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sudah diambil dari penjual' }));
  await waitFor(() => expect(api.calls.some((c) => c.method === 'courierPickup' && c.args[0] === 'o-LKT000101')).toBe(true));
  await waitFor(() => expect(screen.getAllByText('Dalam perjalanan')).toHaveLength(2));
  expect(screen.queryByRole('button', { name: 'Sudah diambil dari penjual' })).toBeNull();
});

it('Navigasi opens Google Maps directions to the station', async () => {
  courier();
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  const nav = await screen.findAllByRole('button', { name: 'Navigasi' });
  await fireEvent.press(nav[0]!);
  expect(open).toHaveBeenCalledWith(expect.stringContaining('destination=-6.29245,106.79295'));
});

it('a parcel taken by another courier shows a message', async () => {
  const api = courier();
  api.failNext('courierPickup', 'order_taken');
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Sudah diambil dari penjual' }));
  expect(await screen.findByText('Paket ini sudah diambil kurir lain')).toBeTruthy();
});

it('Riwayat lists parcels this courier delivered', async () => {
  const api = courier();
  api.couriers.set('o-LKT000103', api.courierId);
  await renderRouter('./src/app', { initialUrl: '/history' });
  expect(await screen.findByText('LKT000103')).toBeTruthy();
  expect(screen.getByText('Loker #1 · MRT Fatmawati')).toBeTruthy();
  expect(screen.getByText('Siap diambil')).toBeTruthy();
});

it('Riwayat is empty before any delivery', async () => {
  courier();
  await renderRouter('./src/app', { initialUrl: '/history' });
  expect(await screen.findByText('Belum ada tugas selesai')).toBeTruthy();
});

it('the courier profile shows name and phone with language and logout', async () => {
  courier();
  await renderRouter('./src/app', { initialUrl: '/courier-profile' });
  expect(await screen.findByText('Daffa Aditya')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'English' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Keluar' })).toBeTruthy();
});

it('an unclaimed parcel already in transit can be taken over', async () => {
  const api = courier();
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  // LKT000102 is in transit with no courier (e.g. a shop parcel at the hub)
  await fireEvent.press(await screen.findByRole('button', { name: 'Ambil tugas ini' }));
  await waitFor(() => expect(api.calls.some((c) => c.method === 'courierPickup' && c.args[0] === 'o-LKT000102')).toBe(true));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Ambil tugas ini' })).toBeNull());
  expect(api.couriers.get('o-LKT000102')).toBe(api.courierId);
});
