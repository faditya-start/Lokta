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
