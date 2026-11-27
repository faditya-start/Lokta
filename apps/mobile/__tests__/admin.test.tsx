import { act, fireEvent, renderRouter, screen, waitFor, within } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

function admin() {
  const api = new FakeLoktaApi();
  api.profile.role = 'admin';
  setApi(api);
  return api;
}

async function openFatmawati(api: FakeLoktaApi) {
  await renderRouter('./src/app', { initialUrl: '/stations' });
  await fireEvent.press(await screen.findByRole('button', { name: /MRT Fatmawati/ }));
  await screen.findByRole('header', { name: 'MRT Fatmawati' });
  return api;
}

it('an admin lands on the overview, not the customer or courier home', async () => {
  admin();
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByLabelText('Anomali terbuka')).toHaveTextContent(/1$/);
  expect(screen.getByLabelText('Stasiun')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Kirim Paket' })).toBeNull();
  expect(screen.queryByLabelText('Tugas')).toBeNull();
  expect(screen).toHavePathname('/overview');
});

it('resolving an anomaly removes it from the list', async () => {
  const api = admin();
  await renderRouter('./src/app', { initialUrl: '/overview' });
  expect(await screen.findByText('Loker offline · MRT Fatmawati')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Selesaikan' }));
  await waitFor(() => expect(api.calls.some((c) => c.method === 'adminResolveAnomaly')).toBe(true));
  expect(await screen.findByText('Tidak ada anomali terbuka')).toBeTruthy();
});

it('remote unlock of an occupied compartment warns and needs a reason', async () => {
  const api = await openFatmawati(admin());
  await fireEvent.press(await screen.findByRole('button', { name: 'Loker #1, Terisi' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remote unlock' }));
  expect(screen.getByText('Loker berisi paket LKT000103. Bila pintu ditutup tanpa paket, order dianggap sudah diambil.')).toBeTruthy();
  const send = screen.getByRole('button', { name: 'Buka loker' });
  expect(send).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Alasan'), 'Pelanggan terkunci');
  await fireEvent.press(screen.getByRole('button', { name: 'Buka loker' }));
  await waitFor(() =>
    expect(api.calls.find((c) => c.method === 'adminUnlock')?.args).toEqual(['cmp-st-fatmawati-1', 'Pelanggan terkunci']),
  );
  expect(await screen.findByText('Perintah buka dikirim ke loker #1')).toBeTruthy();
});

it('maintenance on a reserved compartment is refused with a message', async () => {
  await openFatmawati(admin());
  await fireEvent.press(await screen.findByRole('button', { name: 'Loker #9, Dipesan' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Set maintenance' }));
  await fireEvent.changeText(screen.getByLabelText('Alasan'), 'Engsel');
  await fireEvent.press(screen.getByRole('button', { name: 'Simpan' }));
  expect(await screen.findByText('Loker sedang dipakai order')).toBeTruthy();
});

it('maintenance on an empty compartment turns it red in the grid', async () => {
  await openFatmawati(admin());
  await fireEvent.press(await screen.findByRole('button', { name: 'Loker #2, Kosong' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Set maintenance' }));
  await fireEvent.changeText(screen.getByLabelText('Alasan'), 'Engsel longgar');
  await fireEvent.press(screen.getByRole('button', { name: 'Simpan' }));
  expect(await screen.findByRole('button', { name: 'Loker #2, Maintenance' })).toBeTruthy();
  expect(within(screen.getByLabelText('Detail loker #2')).getByRole('button', { name: 'Akhiri maintenance' })).toBeTruthy();
});

it('a reserved, still empty compartment opens without the parcel warning', async () => {
  await openFatmawati(admin());
  await fireEvent.press(await screen.findByRole('button', { name: 'Loker #9, Dipesan' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remote unlock' }));
  expect(screen.getByLabelText('Alasan')).toBeTruthy();
  expect(screen.queryByText(/Loker berisi paket/)).toBeNull();
});

it('the overview follows changes made elsewhere, live', async () => {
  const api = admin();
  await renderRouter('./src/app', { initialUrl: '/overview' });
  expect(await screen.findByText('Loker offline · MRT Fatmawati')).toBeTruthy();
  // resolved on the web dashboard
  api.anomalyRows[0]!.resolved_at = new Date().toISOString();
  await act(async () => api.emitAdmin('anomalies'));
  expect(await screen.findByText('Tidak ada anomali terbuka')).toBeTruthy();
});

it('other roles never reach the admin screens, and an admin never loops on theirs', async () => {
  const customer = new FakeLoktaApi();
  setApi(customer);
  await renderRouter('./src/app', { initialUrl: '/overview' });
  expect(await screen.findByText('Halo, Indy Agustin')).toBeTruthy();
  screen.unmount();

  admin();
  await renderRouter('./src/app', { initialUrl: '/maps' });
  await waitFor(() => expect(screen).toHavePathname('/overview'));
});

it('an admin opening a courier route ends on the overview', async () => {
  admin();
  await renderRouter('./src/app', { initialUrl: '/tasks' });
  await waitFor(() => expect(screen).toHavePathname('/overview'));
});

