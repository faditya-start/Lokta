import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as Location from 'expo-location';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: -6.29, longitude: 106.79 } })),
  Accuracy: { Balanced: 3 },
}));

beforeEach(() => setApi(new FakeLoktaApi()));

it('falls back to Jakarta Selatan when location is denied', async () => {
  await renderRouter('./src/app', { initialUrl: '/maps' });
  expect(await screen.findByText('Lokasi tidak diizinkan — menampilkan sekitar Jakarta Selatan')).toBeTruthy();
  expect(await screen.findByLabelText('MRT Cipete Raya')).toBeTruthy();
});

it('uses the device location when allowed', async () => {
  (Location.requestForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted', granted: true });
  await renderRouter('./src/app', { initialUrl: '/maps' });
  await screen.findByLabelText('MRT Fatmawati');
  expect(screen.queryByText('Lokasi tidak diizinkan — menampilkan sekitar Jakarta Selatan')).toBeNull();
  expect(Location.getCurrentPositionAsync).toHaveBeenCalled();
});

it('filters stations by name and opens Check Lockers', async () => {
  await renderRouter('./src/app', { initialUrl: '/maps' });
  await screen.findByLabelText('MRT Fatmawati');
  await fireEvent.changeText(screen.getByLabelText('Cari stasiun'), 'cipete');
  expect(screen.queryByLabelText('MRT Fatmawati')).toBeNull();
  await fireEvent.press(screen.getByLabelText('MRT Cipete Raya'));
  expect(await screen.findByText('Kecil · 30 × 20 × 10 cm')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pilih Loker' })).toBeTruthy();
});

it('blocks booking at an offline station', async () => {
  await renderRouter('./src/app', { initialUrl: '/station/st-serpong' });
  expect(await screen.findByText('Stasiun sedang offline')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pilih Loker' })).toBeDisabled();
});
