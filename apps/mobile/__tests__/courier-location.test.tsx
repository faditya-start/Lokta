import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

const mockLoc: {
  granted: boolean;
  canAskAgain?: boolean;
  onPosition?: (p: { coords: { latitude: number; longitude: number; accuracy: number } }) => void;
  watch: jest.Mock;
  remove: jest.Mock;
} = { granted: true, watch: jest.fn(), remove: jest.fn() };

jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: mockLoc.granted, status: mockLoc.granted ? 'granted' : 'denied', canAskAgain: mockLoc.canAskAgain ?? true })),
  watchPositionAsync: jest.fn(async (options: unknown, cb: typeof mockLoc.onPosition) => {
    mockLoc.watch(options);
    mockLoc.onPosition = cb;
    return { remove: mockLoc.remove };
  }),
  Accuracy: { Balanced: 3 },
}));

function courier({ carrying }: { carrying: boolean }) {
  const api = new FakeLoktaApi();
  api.profile.role = 'courier';
  if (carrying) api.couriers.set('o-LKT000102', api.courierId); // LKT000102 is in transit
  setApi(api);
  return api;
}

const fix = (lat: number, lng: number) => act(async () => mockLoc.onPosition?.({ coords: { latitude: lat, longitude: lng, accuracy: 12 } }));

beforeEach(() => {
  mockLoc.granted = true;
  mockLoc.canAskAgain = true;
  mockLoc.onPosition = undefined;
  mockLoc.watch.mockClear();
  mockLoc.remove.mockClear();
});

it('a courier carrying a parcel shares their position', async () => {
  const api = courier({ carrying: true });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('Lokasi dibagikan ke penerima')).toBeTruthy();
  expect(mockLoc.watch).toHaveBeenCalledWith(expect.objectContaining({ timeInterval: 15000, distanceInterval: 50 }));
  await fix(-6.27, 106.8);
  await waitFor(() => expect(api.lastCourierLocation).toEqual({ lat: -6.27, lng: 106.8, accuracy: 12 }));
});

it('no parcel in hand, no tracking', async () => {
  courier({ carrying: false });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('LKT000101')).toBeTruthy();
  expect(mockLoc.watch).not.toHaveBeenCalled();
  expect(screen.queryByText('Lokasi dibagikan ke penerima')).toBeNull();
});

it('denied permission leaves the tasks usable with a note', async () => {
  mockLoc.granted = false;
  const api = courier({ carrying: true });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('Lokasi tidak dibagikan')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Izinkan lokasi' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sudah diambil dari penjual' }));
  await waitFor(() => expect(api.calls.some((c) => c.method === 'courierPickup')).toBe(true));
});

it('a failed upload is silent and the next position is still sent', async () => {
  const api = courier({ carrying: true });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  await screen.findByText('Lokasi dibagikan ke penerima');
  api.failNext('courierUpdateLocation', 'network');
  await fix(-6.27, 106.8);
  await fix(-6.28, 106.81);
  await waitFor(() => expect(api.lastCourierLocation).toMatchObject({ lat: -6.28, lng: 106.81 }));
  expect(screen.queryByText(/Tidak ada koneksi/)).toBeNull();
});

it('stops watching when the screen goes away', async () => {
  courier({ carrying: true });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  await screen.findByText('Lokasi dibagikan ke penerima');
  await act(async () => screen.unmount());
  expect(mockLoc.remove).toHaveBeenCalled();
});

it('a permanently denied permission points to the settings instead of a dead button', async () => {
  mockLoc.granted = false;
  mockLoc.canAskAgain = false;
  const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  courier({ carrying: true });
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  expect(await screen.findByText('Lokasi diblokir — aktifkan di Pengaturan')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Izinkan lokasi' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Buka Pengaturan' }));
  expect(openSettings).toHaveBeenCalled();
  openSettings.mockRestore();
});
