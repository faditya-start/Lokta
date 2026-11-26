import { encodeStationQr } from '@lokta/shared';
import { renderHook } from '@testing-library/react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { useStationSession } from '../src/features/courier/useStationSession';
import { setApi } from '../src/lib/apiInstance';
import { createQueryClient } from '../src/lib/queryClient';

const camera: { onScan?: (e: { data: string; type: string }) => void } = {};

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [{ granted: true, canAskAgain: true, status: 'granted' }, jest.fn()],
    CameraView: (props: { onBarcodeScanned?: (e: { data: string; type: string }) => void }) => {
      camera.onScan = props.onBarcodeScanned;
      return <View testID="camera" />;
    },
  };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Success: 'success' } }));

const KIOSK = '5a000000-0000-4000-8000-000000000001';
const OTHER = '5a000000-0000-4000-8000-000000000002';

/** Courier with two parcels at Fatmawati (station id = KIOSK): LKT000101 in #9, LKT000102 in #1. */
function setup() {
  const api = new FakeLoktaApi();
  api.profile.role = 'courier';
  api.stations[0]!.stationId = KIOSK;
  for (const o of api.orders) if (o.station.id === 'st-fatmawati') o.station = { id: KIOSK, name: 'MRT Fatmawati' };
  api.order('LKT000102').station = { id: KIOSK, name: 'MRT Fatmawati' };
  setApi(api);
  return api;
}

const scan = (data: string) => act(async () => camera.onScan?.({ data, type: 'qr' }));
const unlocks = (api: FakeLoktaApi) => api.calls.filter((c) => c.method === 'requestUnlock');

async function openSession(api: FakeLoktaApi) {
  await renderRouter('./src/app', { initialUrl: `/courier-station/${KIOSK}` });
  await screen.findByTestId('camera');
  await scan(encodeStationQr(KIOSK, 'n1'));
  await screen.findByRole('button', { name: 'Buka loker #9' });
  return api;
}

beforeEach(() => {
  camera.onScan = undefined;
});

it('one kiosk scan lists every parcel for this station and opens them one by one', async () => {
  const api = await openSession(setup());
  expect(screen.getByText('MRT Fatmawati')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Buka loker #1' })).toBeTruthy();
  expect(screen.getByText('0 dari 2 paket tersimpan')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #9' }));
  expect(await screen.findByText('Masukkan paket dan tutup pintu')).toBeTruthy();
  expect(unlocks(api)[0]!.args).toEqual([KIOSK, 'n1', 'o-LKT000101']);

  // the device closes the door: the order becomes ready for pickup
  api.order('LKT000101').status = 'ready_for_pickup';
  await act(async () => api.emitOrderChange('o-LKT000101'));
  expect(await screen.findByText('Paket tersimpan')).toBeTruthy();
  expect(screen.getByText('1 dari 2 paket tersimpan')).toBeTruthy();
});

it('a rotated kiosk code asks for a rescan without losing finished parcels', async () => {
  const api = await openSession(setup());
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #9' }));
  api.order('LKT000101').status = 'ready_for_pickup';
  await act(async () => api.emitOrderChange('o-LKT000101'));
  await screen.findByText('Paket tersimpan');

  api.failNext('requestUnlock', 'qr_expired');
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #1' }));
  expect(await screen.findByText('Kode kiosk sudah berganti — pindai ulang')).toBeTruthy();
  expect(screen.getByText('Paket tersimpan')).toBeTruthy();

  await scan(encodeStationQr(KIOSK, 'n2'));
  await waitFor(() => expect(screen.queryByText('Kode kiosk sudah berganti — pindai ulang')).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #1' }));
  await waitFor(() => expect(unlocks(api).at(-1)!.args).toEqual([KIOSK, 'n2', 'o-LKT000102', expect.stringMatching(/^st_/)]));
  expect(await screen.findByText('Masukkan paket dan tutup pintu')).toBeTruthy();
});

it('refuses a QR from another station without calling the API', async () => {
  const api = setup();
  await renderRouter('./src/app', { initialUrl: `/courier-station/${KIOSK}` });
  await screen.findByTestId('camera');
  await scan(encodeStationQr(OTHER, 'n1'));
  expect(await screen.findByText('QR ini milik stasiun lain')).toBeTruthy();
  expect(unlocks(api)).toHaveLength(0);
});

it('opening the same parcel twice at once sends one unlock', async () => {
  const api = setup();
  const client = createQueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const hook = await renderHook(() => useStationSession(KIOSK), { wrapper });
  await waitFor(() => expect(hook.result.current.tasks).toHaveLength(2));
  await act(async () => hook.result.current.setCode(KIOSK, 'n1'));
  await act(async () => {
    await Promise.all([hook.result.current.open('o-LKT000101'), hook.result.current.open('o-LKT000101')]);
  });
  expect(unlocks(api)).toHaveLength(1);
  expect(hook.result.current.statusOf('o-LKT000101')).toBe('open');
});

it('reporting a parcel too big moves it to a new locker', async () => {
  await openSession(setup());
  const reports = screen.getAllByRole('button', { name: 'Laporkan masalah' });
  await fireEvent.press(reports[0]!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Paket tidak muat' }));
  expect(await screen.findByRole('button', { name: 'Buka loker #13' })).toBeTruthy();
});

it('no replacement locker tells the courier to contact the operator', async () => {
  const api = setup();
  api.order('LKT000101').size = 'L';
  await openSession(api);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Laporkan masalah' })[0]!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Paket tidak muat' }));
  expect(await screen.findByText('Tidak ada loker pengganti — hubungi operator')).toBeTruthy();
});

it('the Tugas card starts a session at that station', async () => {
  setup();
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  const start = await screen.findAllByRole('button', { name: 'Mulai di stasiun' });
  await fireEvent.press(start[0]!);
  await waitFor(() => expect(screen).toHavePathname(`/courier-station/${KIOSK}`));
});

it('a door closed without the parcel can be reopened or reported', async () => {
  const api = await openSession(setup());
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #9' }));
  expect(await screen.findByText('Masukkan paket dan tutup pintu')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Buka lagi loker #9' }));
  await waitFor(() => expect(unlocks(api)).toHaveLength(2));
  await fireEvent.press(screen.getAllByRole('button', { name: 'Laporkan masalah' })[0]!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Paket tidak muat' }));
  expect(await screen.findByRole('button', { name: 'Buka loker #13' })).toBeTruthy();
});

it('reporting while the door is open asks to close it first', async () => {
  const api = await openSession(setup());
  api.failNext('reportProblem', 'door_open');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Laporkan masalah' })[0]!);
  await fireEvent.press(await screen.findByRole('button', { name: 'Kompartemen rusak' }));
  expect(await screen.findByText('Tutup pintu loker dulu sebelum melaporkan masalah')).toBeTruthy();
});

it('the manual code button starts the session', async () => {
  setup();
  await renderRouter('./src/app', { initialUrl: `/courier-station/${KIOSK}` });
  expect(await screen.findByRole('button', { name: 'Mulai sesi' })).toBeTruthy();
});

it('after the first open, the station ticket keeps working when the kiosk code rotates', async () => {
  const api = await openSession(setup());
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #9' }));
  await screen.findByText('Masukkan paket dan tutup pintu');

  api.codeExpired = true; // the scanned code is long gone
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #1' }));
  await waitFor(() => expect(unlocks(api)).toHaveLength(2));
  expect(unlocks(api)[1]!.args[3]).toMatch(/^st_/);
  await waitFor(() => expect(screen.getAllByText('Masukkan paket dan tutup pintu')).toHaveLength(2));
  expect(screen.queryByText('Kode kiosk sudah berganti — pindai ulang')).toBeNull();
});

it('an expired ticket falls back to a rescan', async () => {
  const api = await openSession(setup());
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #9' }));
  await screen.findByText('Masukkan paket dan tutup pintu');
  api.codeExpired = true;
  api.stationTickets.clear(); // ten minutes later
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker #1' }));
  expect(await screen.findByText('Kode kiosk sudah berganti — pindai ulang')).toBeTruthy();
});
