import { act, fireEvent, renderRouter, screen, testRouter, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setLanguage } from '../src/i18n';
import { qrCache } from '../src/features/access/qrCache';
import { setApi } from '../src/lib/apiInstance';

afterEach(() => act(() => setLanguage('id')));

async function typePin(pin: string) {
  for (const d of pin) await fireEvent.press(screen.getByRole('button', { name: d }));
}

it('switches the app to English and saves it to the profile', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/profile' });
  await fireEvent.press(await screen.findByRole('button', { name: 'English' }));
  await waitFor(() => expect(api.profile.language).toBe('en'));
  await testRouter.push('/');
  expect(await screen.findByText('Hi, Indy Agustin')).toBeTruthy();
});

it('edits the profile', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/profile' });
  const phone = await screen.findByLabelText('No. telepon');
  await waitFor(() => expect(phone.props.value).toBe('08878876554'));
  await fireEvent.changeText(phone, '0811111111');
  await fireEvent.press(screen.getByRole('button', { name: 'Simpan' }));
  await waitFor(() => expect(api.profile.phone).toBe('0811111111'));
});

it('changing the PIN with a wrong current PIN shows the attempts left', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/set-pin' });
  await screen.findByText('Masukkan PIN saat ini');
  await typePin('000000');
  expect(await screen.findByText('PIN salah, sisa 4 percobaan')).toBeTruthy();
});

it('changes the PIN after the current one is verified', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/set-pin' });
  await screen.findByText('Masukkan PIN saat ini');
  await typePin('123456');
  await screen.findByText('Masukkan PIN baru');
  await typePin('654321');
  await screen.findByText('Ulangi PIN baru');
  await typePin('654321');
  await waitFor(() => expect(api.pin).toBe('654321'));
});

const savedEntry = (userId: string) => ({
  token: { token: 'lk_x', qr: 'LOKTA:A:lk_x', expires_at: new Date(Date.now() + 3600_000).toISOString(), access_version: 1 },
  userId, code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1,
});

it('logs out and removes saved QRs from the device', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await qrCache.save('o-LKT000103', savedEntry(api.profile.id));
  await renderRouter('./src/app', { initialUrl: '/profile' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Keluar' }));
  expect(await screen.findByRole('button', { name: 'Masuk' })).toBeTruthy();
  await expect(qrCache.list()).resolves.toEqual([]);
});

it('a different user signing in never inherits the previous user’s saved QRs', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await qrCache.clearAll();
  await qrCache.save('o-old', savedEntry('previous-user'));
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByText('Halo, Indy Agustin');
  await waitFor(async () => expect(await qrCache.list()).toEqual([]));
});
