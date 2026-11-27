import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp } from './AdminApp';
import { FakeAdminApi } from './fakeApi';

async function openFatmawati() {
  const api = new FakeAdminApi();
  const user = userEvent.setup();
  render(<AdminApp api={api} onLogout={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  await user.click(await screen.findByRole('button', { name: 'MRT Fatmawati' }));
  await screen.findByRole('heading', { name: 'MRT Fatmawati' });
  return { api, user };
}

it('the grid labels each compartment by its state', async () => {
  await openFatmawati();
  expect(await screen.findByRole('button', { name: 'Loker #3, Pintu terbuka' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Loker #2, Lewat batas simpan' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Loker #5, Kosong' })).toBeInTheDocument();
});

it('a compartment with a parcel shows its order and stored time', async () => {
  const { user } = await openFatmawati();
  await user.click(await screen.findByRole('button', { name: /^Loker #1,/ }));
  const panel = await screen.findByRole('region', { name: 'Loker #1' });
  expect(panel).toHaveTextContent('LKT000103');
  expect(panel).toHaveTextContent('Tersimpan 2 j 25 m');
  expect(panel).toHaveTextContent('28,0 °C');
  expect(within(panel).getByRole('list', { name: 'Riwayat event' })).toBeInTheDocument();
});

it('remote unlock of an occupied compartment warns and needs a reason', async () => {
  const { api, user } = await openFatmawati();
  await user.click(await screen.findByRole('button', { name: /^Loker #1,/ }));
  await user.click(screen.getByRole('button', { name: 'Remote unlock' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('Loker berisi paket LKT000103. Bila pintu ditutup tanpa paket, order dianggap sudah diambil.');
  const send = within(dialog).getByRole('button', { name: 'Buka loker' });
  expect(send).toBeDisabled();
  await user.type(within(dialog).getByLabelText('Alasan'), 'Pelanggan terkunci');
  await user.click(send);
  expect(api.calls).toContainEqual({ method: 'unlock', args: ['st-a-c1', 'Pelanggan terkunci'] });
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('maintenance is refused on a reserved compartment', async () => {
  const { user } = await openFatmawati();
  await user.click(await screen.findByRole('button', { name: /^Loker #4,/ }));
  await user.click(screen.getByRole('button', { name: 'Set maintenance' }));
  const dialog = await screen.findByRole('dialog');
  await user.type(within(dialog).getByLabelText('Alasan'), 'Engsel');
  await user.click(within(dialog).getByRole('button', { name: 'Simpan' }));
  expect(await within(dialog).findByRole('alert')).toHaveTextContent('Loker sedang dipakai order');
});

it('maintenance on an empty compartment, then ending it', async () => {
  const { api, user } = await openFatmawati();
  await user.click(await screen.findByRole('button', { name: /^Loker #5,/ }));
  await user.click(screen.getByRole('button', { name: 'Set maintenance' }));
  await user.type(within(await screen.findByRole('dialog')).getByLabelText('Alasan'), 'Engsel longgar');
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Simpan' }));
  expect(api.calls).toContainEqual({ method: 'setMaintenance', args: ['st-a-c5', true, 'Engsel longgar'] });
  expect(await screen.findByRole('button', { name: 'Akhiri maintenance' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Loker #5, Maintenance' })).toBeInTheDocument();
});

it('a reserved, still empty compartment opens without the parcel warning', async () => {
  const { user } = await openFatmawati();
  await user.click(await screen.findByRole('button', { name: /^Loker #4,/ }));
  await user.click(screen.getByRole('button', { name: 'Remote unlock' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).not.toHaveTextContent('Loker berisi paket');
});
