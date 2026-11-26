import { renderRouter, screen } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';
import { formatRupiah } from '../src/lib/format';

it('formats rupiah the Indonesian way', () => {
  expect(formatRupiah(150000)).toBe('Rp150.000');
  expect(formatRupiah(412000)).toBe('Rp412.000');
  expect(formatRupiah(0)).toBe('Rp0');
});

it('shows greeting, balance, active parcels and the recommended station', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Halo, Indy Agustin')).toBeTruthy();
  expect(await screen.findByText('Rp150.000')).toBeTruthy();
  // two ready orders in the fake seed, both offer their QR
  expect((await screen.findAllByRole('button', { name: 'Tampilkan QR' })).length).toBe(2);
  // closest good station to the default location (Jakarta Selatan)
  expect(await screen.findByText('MRT Cipete Raya')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Kirim Paket' })).toBeTruthy();
});

it('has the five tabs from the mockup', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/' });
  await screen.findByText('Halo, Indy Agustin');
  for (const name of ['Beranda', 'Peta', 'Pindai', 'Pesanan', 'Profil']) {
    expect(screen.getByLabelText(name)).toBeTruthy();
  }
});

it('applies the language saved in the profile on startup', async () => {
  const api = new FakeLoktaApi();
  api.profile.language = 'en';
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('Hi, Indy Agustin')).toBeTruthy();
  const { setLanguage } = jest.requireActual('../src/i18n');
  setLanguage('id');
});
