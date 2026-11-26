import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp } from './AdminApp';
import { FakeAdminApi } from './fakeApi';

function setup() {
  const api = new FakeAdminApi();
  const user = userEvent.setup();
  render(<AdminApp api={api} onLogout={() => {}} />);
  return { api, user };
}

async function fillStation(user: ReturnType<typeof userEvent.setup>, lat: string) {
  await user.type(screen.getByLabelText('Nama stasiun'), 'LRT Velodrome');
  await user.selectOptions(screen.getByLabelText('Jenis'), 'lrt');
  await user.type(screen.getByLabelText('Alamat'), 'Rawamangun');
  await user.type(screen.getByLabelText('Latitude'), lat);
  await user.type(screen.getByLabelText('Longitude'), '106.89');
  await user.click(screen.getByRole('button', { name: 'Simpan stasiun' }));
}

it('adds a station', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  await user.click(await screen.findByRole('button', { name: 'Tambah stasiun' }));
  await fillStation(user, '-6.19');
  expect(api.calls).toContainEqual({
    method: 'upsertStation',
    args: [{ id: null, name: 'LRT Velodrome', type: 'lrt', address: 'Rawamangun', lat: -6.19, lng: 106.89 }],
  });
  expect(await screen.findByRole('row', { name: /LRT Velodrome/ })).toBeInTheDocument();
});

it('validates coordinates before calling the server', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  await user.click(await screen.findByRole('button', { name: 'Tambah stasiun' }));
  await fillStation(user, '91');
  expect(await screen.findByRole('alert')).toHaveTextContent('Latitude harus antara -90 dan 90');
  expect(api.calls.some((c) => c.method === 'upsertStation')).toBe(false);
});

it('adds compartments to a station', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  await user.click(await screen.findByRole('button', { name: 'MRT Fatmawati' }));
  await user.click(await screen.findByRole('button', { name: 'Tambah kompartemen' }));
  const dialog = await screen.findByRole('dialog');
  await user.selectOptions(within(dialog).getByLabelText('Ukuran'), 'M');
  await user.clear(within(dialog).getByLabelText('Jumlah'));
  await user.type(within(dialog).getByLabelText('Jumlah'), '2');
  await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
  expect(api.calls).toContainEqual({ method: 'addCompartments', args: ['st-a', 'M', 2] });
  expect(await screen.findByText('Loker #7–#8 ditambahkan')).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Loker #8, Kosong' })).toBeInTheDocument();
});

it('creates a courier and reports a taken email', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Akun' }));
  await user.click(await screen.findByRole('button', { name: 'Tambah akun' }));
  const form = await screen.findByRole('form', { name: 'Tambah akun' });
  await user.type(within(form).getByLabelText('Email'), 'courier@lokta.test');
  await user.type(within(form).getByLabelText('Password'), 'rahasia123');
  await user.type(within(form).getByLabelText('Nama'), 'Kurir Dua');
  await user.click(within(form).getByRole('button', { name: 'Buat akun' }));
  expect(await within(form).findByRole('alert')).toHaveTextContent('Email sudah dipakai');

  await user.clear(within(form).getByLabelText('Email'));
  await user.type(within(form).getByLabelText('Email'), 'kurir2@lokta.test');
  await user.click(within(form).getByRole('button', { name: 'Buat akun' }));
  expect(api.calls.filter((c) => c.method === 'createAccount').at(-1)!.args[0]).toMatchObject({
    email: 'kurir2@lokta.test', role: 'courier', fullName: 'Kurir Dua', stationId: null,
  });
  expect(await screen.findByRole('row', { name: /Kurir Dua/ })).toBeInTheDocument();
});

it('a short password is caught before calling the server', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Akun' }));
  await user.click(await screen.findByRole('button', { name: 'Tambah akun' }));
  const form = await screen.findByRole('form', { name: 'Tambah akun' });
  await user.type(within(form).getByLabelText('Email'), 'x@lokta.test');
  await user.type(within(form).getByLabelText('Password'), 'pendek7');
  await user.type(within(form).getByLabelText('Nama'), 'X');
  await user.click(within(form).getByRole('button', { name: 'Buat akun' }));
  expect(await within(form).findByRole('alert')).toHaveTextContent('Password minimal 8 karakter');
  expect(api.calls.some((c) => c.method === 'createAccount')).toBe(false);
});

it('disables a courier after confirming', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Akun' }));
  const row = await screen.findByRole('row', { name: /Budi Kurir/ });
  await user.click(within(row).getByRole('button', { name: 'Nonaktifkan' }));
  const dialog = await screen.findByRole('dialog');
  expect(dialog).toHaveTextContent('Kurir ini tidak bisa login lagi. Paket yang sedang dibawa tetap atas namanya.');
  await user.click(within(dialog).getByRole('button', { name: 'Nonaktifkan' }));
  expect(api.calls).toContainEqual({ method: 'setAccountActive', args: ['u-kurir', false] });
  expect(await within(screen.getByRole('row', { name: /Budi Kurir/ })).findByText('Nonaktif')).toBeInTheDocument();
});

it('the audit log shows actions with their reason', async () => {
  const { user } = setup();
  await user.click(screen.getByRole('button', { name: 'Audit' }));
  const row = await screen.findByRole('row', { name: /Remote unlock/ });
  expect(row).toHaveTextContent('Admin LOKTA');
  expect(row).toHaveTextContent('Uji coba');
});
