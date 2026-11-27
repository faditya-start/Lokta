import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FakeShopApi } from './fakeShopApi';
import { ShopApp } from './ShopApp';
import { ShopApiError } from './types';

function setup(api = new FakeShopApi()) {
  const user = userEvent.setup();
  render(<ShopApp api={api} />);
  return { api, user };
}

async function toCheckout(user: ReturnType<typeof userEvent.setup>, items = 2) {
  const add = await screen.findAllByRole('button', { name: /Tambah ke keranjang/ });
  for (let i = 0; i < items; i++) await user.click(add[i]!);
  await user.click(screen.getByRole('button', { name: 'Checkout' }));
  await screen.findByRole('heading', { name: 'Checkout' });
}

/** Checkout asks for the LOKTA account first: stations are only visible to signed-in users. */
async function signIn(user: ReturnType<typeof userEvent.setup>, email = 'customer@lokta.test') {
  await user.type(screen.getByLabelText('Email akun LOKTA'), email);
  await user.type(screen.getByLabelText('Password'), 'secret');
  await user.click(screen.getByRole('button', { name: 'Masuk' }));
}

async function pay(user: ReturnType<typeof userEvent.setup>) {
  await signIn(user);
  await user.click(await screen.findByRole('button', { name: 'Bayar & pesan' }));
}

it('stations load only after signing in, as the server requires', async () => {
  const { api, user } = setup();
  await toCheckout(user, 1);
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(api.calls.some((c) => c.method === 'stations')).toBe(false);
  await signIn(user);
  expect((await screen.findAllByRole('radio')).length).toBeGreaterThan(0);
});

it('the catalog shows the shop and its products', async () => {
  setup();
  expect(screen.getByRole('heading', { name: 'Toko Contoh LOKTA' })).toBeInTheDocument();
  expect(await screen.findAllByRole('button', { name: /Tambah ke keranjang/ })).toHaveLength(4);
});

it('two items ship as a medium parcel, with the AI pick first and offline stations disabled', async () => {
  const { user } = setup();
  await toCheckout(user, 2);
  await signIn(user);
  expect(screen.getByText('Ukuran paket: Sedang (M)')).toBeInTheDocument();
  expect(screen.getByText('LOKTA Station Pickup')).toBeInTheDocument();
  const options = await screen.findAllByRole('radio');
  expect(within(options[0]!.closest('label')!).getByText('Rekomendasi AI')).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: /MRT Blok M/ })).toBeDisabled();
});

it('a courier account cannot check out', async () => {
  const api = new FakeShopApi();
  api.role = 'courier';
  const { user } = setup(api);
  await toCheckout(user);
  await signIn(user, 'courier@lokta.test');
  expect(await screen.findByRole('alert')).toHaveTextContent('Gunakan akun customer LOKTA');
  expect(api.calls.some((c) => c.method === 'stations' || c.method === 'checkout')).toBe(false);
});

it('paying places the order and shows its code', async () => {
  const { api, user } = setup();
  await toCheckout(user, 2);
  await pay(user);
  expect(await screen.findByText('LKT990001')).toBeInTheDocument();
  const checkout = api.calls.find((c) => c.method === 'checkout')!.args[0] as { size: string; items: unknown[]; stationId: string };
  expect(checkout.size).toBe('M');
  expect(checkout.items).toHaveLength(2);
  expect(checkout.stationId).toBe(api.recommendedId);
  expect(screen.getByText('Buka app LOKTA untuk melacak paket')).toBeInTheDocument();
});

it('a full station keeps the cart and asks for another', async () => {
  const api = new FakeShopApi();
  api.failNext('checkout', new ShopApiError('no_compartment_available'));
  const { user } = setup(api);
  await toCheckout(user, 2);
  await pay(user);
  expect(await screen.findByRole('alert')).toHaveTextContent('Loker ukuran ini penuh di stasiun itu, pilih stasiun lain');
  expect(screen.getByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
  expect(screen.getByText('Ukuran paket: Sedang (M)')).toBeInTheDocument();
});

it('simulating the journey adds one stop per press, then says it is near the station', async () => {
  const { api, user } = setup();
  await toCheckout(user, 1);
  await pay(user);
  const step = await screen.findByRole('button', { name: 'Simulasikan perjalanan paket' });
  await user.click(step);
  expect(await screen.findByText('Pusat Sortir, Tangerang')).toBeInTheDocument();
  await user.click(step);
  await user.click(step);
  expect(await screen.findByText('Menuju MRT Fatmawati')).toBeInTheDocument();
  await user.click(step);
  expect(await screen.findByText('Paket sudah menuju stasiun — tunggu kurir')).toBeInTheDocument();
  expect(api.calls.filter((c) => c.method === 'advance')).toHaveLength(4);
});

it('a double click advances once', async () => {
  const api = new FakeShopApi();
  api.advanceDelayMs = 200;
  const { user } = setup(api);
  await toCheckout(user, 1);
  await pay(user);
  await user.dblClick(await screen.findByRole('button', { name: 'Simulasikan perjalanan paket' }));
  await screen.findByText('Pusat Sortir, Tangerang');
  expect(api.calls.filter((c) => c.method === 'advance')).toHaveLength(1);
});
