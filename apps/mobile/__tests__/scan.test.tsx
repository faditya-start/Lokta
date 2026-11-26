import { encodeAccessQr, encodeStationQr } from '@lokta/shared';
import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

const camera: { onScan?: (e: { data: string; type: string }) => void; granted: boolean } = { granted: true };

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native');
  return {
    useCameraPermissions: () => [{ granted: camera.granted, canAskAgain: true, status: camera.granted ? 'granted' : 'denied' }, jest.fn()],
    CameraView: (props: { onBarcodeScanned?: (e: { data: string; type: string }) => void }) => {
      camera.onScan = props.onBarcodeScanned;
      return <View testID="camera" />;
    },
  };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), notificationAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' }, NotificationFeedbackType: { Success: 'success' } }));

async function openScanner(api: FakeLoktaApi) {
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/scan' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Pindai loker' }));
}

const scan = (data: string) => act(async () => camera.onScan?.({ data, type: 'qr' }));

beforeEach(() => {
  camera.granted = true;
  camera.onScan = undefined;
});

it('lists my ready parcels by default', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/scan' });
  expect((await screen.findAllByRole('button', { name: 'Tampilkan QR' })).length).toBe(2);
});

const KIOSK = '5a000000-0000-4000-8000-000000000001';

it('scanning the kiosk QR opens my locker', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000103').station = { id: KIOSK, name: 'MRT Fatmawati' };
  await openScanner(api);
  await screen.findByTestId('camera');
  await scan(encodeStationQr(KIOSK, 'n1'));
  expect(await screen.findByText('Loker #1 terbuka')).toBeTruthy();
  expect(api.calls.find((c) => c.method === 'requestUnlock')!.args).toEqual([KIOSK, 'n1', undefined]);
});

it('asks which parcel when two are ready at the station', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000104').station = { id: 'st-fatmawati', name: 'MRT Fatmawati' };
  await openScanner(api);
  await fireEvent.changeText(screen.getByLabelText('Kode manual dari layar loker'), 'abc234');
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'LKT000104 · Loker #9' }));
  expect(await screen.findByText('Loker #9 terbuka')).toBeTruthy();
  const unlocks = api.calls.filter((c) => c.method === 'requestUnlock');
  expect(unlocks.at(-1)!.args).toEqual(['st-fatmawati', 'ABC234', 'o-LKT000104']);
});

it('shows the storage fee card when the parcel is overdue', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000104').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  await openScanner(api);
  await fireEvent.press(screen.getByRole('button', { name: 'MRT Cipete Raya' }));
  await fireEvent.changeText(screen.getByLabelText('Kode manual dari layar loker'), 'ABC234');
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker' }));
  expect(await screen.findByText('Biaya penyimpanan tambahan belum dibayar')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Bayar Biaya Penyimpanan' })).toBeTruthy();
});

it('keeps manual entry usable when camera permission is denied', async () => {
  camera.granted = false;
  await openScanner(new FakeLoktaApi());
  expect(await screen.findByText('Izin kamera ditolak. Anda tetap bisa memasukkan kode manual.')).toBeTruthy();
  expect(screen.queryByTestId('camera')).toBeNull();
  expect(screen.getByLabelText('Kode manual dari layar loker')).toBeTruthy();
});

it('explains an access QR instead of calling the server', async () => {
  const api = new FakeLoktaApi();
  await openScanner(api);
  await screen.findByTestId('camera');
  await scan(encodeAccessQr('lk_someone'));
  expect(await screen.findByText('Ini QR akses — tunjukkan ke pemindai di loker')).toBeTruthy();
  expect(api.calls.some((c) => c.method === 'requestUnlock')).toBe(false);
});

it('reads the same QR only once while the camera keeps seeing it', async () => {
  const api = new FakeLoktaApi();
  await openScanner(api);
  await screen.findByTestId('camera');
  const qr = encodeStationQr('00000000-0000-4000-8000-000000000000', 'n1');
  await scan(qr);
  await scan(qr);
  await scan(qr);
  await waitFor(() => expect(api.calls.filter((c) => c.method === 'requestUnlock')).toHaveLength(1));
});
