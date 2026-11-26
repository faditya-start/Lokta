import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { qrCache } from '../src/features/access/qrCache';
import { setApi } from '../src/lib/apiInstance';

const USER = 'ac000000-0000-4000-8000-000000000001';

async function saveQr() {
  await qrCache.save('o-LKT000103', {
    token: { token: 'lk_saved', qr: 'LOKTA:A:lk_saved', expires_at: new Date(Date.now() + 3600_000).toISOString(), access_version: 1 },
    userId: USER,
    code: 'LKT000103',
    stationName: 'MRT Fatmawati',
    compartmentNumber: 1,
  });
}

beforeEach(async () => {
  await qrCache.clearAll();
});

it('cold start without signal: Home lists the saved QR and opens it', async () => {
  await saveQr();
  const api = new FakeLoktaApi();
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('QR tersimpan di perangkat ini')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'LKT000103 · MRT Fatmawati · Loker #1' }));
  expect((await screen.findByTestId('access-qr')).props.children).toBe('LOKTA:A:lk_saved');
  expect(screen.getByText('Ditampilkan dari penyimpanan perangkat')).toBeTruthy();
});

it('cold start without signal: Scan › QR saya lists the saved QR too', async () => {
  await saveQr();
  const api = new FakeLoktaApi();
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/scan' });
  expect(await screen.findByRole('button', { name: 'LKT000103 · MRT Fatmawati · Loker #1' })).toBeTruthy();
});

it('session could not be restored offline: the login screen still opens the saved QR', async () => {
  await saveQr();
  const api = new FakeLoktaApi();
  api.userId = null;
  api.online = false;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('QR tersimpan di perangkat ini')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'LKT000103 · MRT Fatmawati · Loker #1' }));
  expect((await screen.findByTestId('access-qr')).props.children).toBe('LOKTA:A:lk_saved');
  expect(screen.getByText('Ditampilkan dari penyimpanan perangkat')).toBeTruthy();
  expect(api.calls.filter((c) => c.method === 'accessState')).toHaveLength(0);
});

it('the login screen shows nothing extra when no QR is saved', async () => {
  const api = new FakeLoktaApi();
  api.userId = null;
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByRole('button', { name: 'Masuk' });
  expect(screen.queryByText('QR tersimpan di perangkat ini')).toBeNull();
});
