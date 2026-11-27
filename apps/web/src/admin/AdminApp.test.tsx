import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp } from './AdminApp';
import { FakeAdminApi } from './fakeApi';

function setup() {
  const api = new FakeAdminApi();
  const onLogout = vi.fn();
  render(<AdminApp api={api} onLogout={onLogout} />);
  return { api, onLogout, user: userEvent.setup() };
}

it('Ringkasan shows the network cards and 7 days of orders', async () => {
  setup();
  expect(await screen.findByRole('heading', { name: 'Ringkasan' })).toBeInTheDocument();
  expect(await screen.findByLabelText('Stasiun online')).toHaveTextContent('1/2');
  expect(screen.getByLabelText('Okupansi')).toHaveTextContent('25%');
  expect(screen.getByLabelText('Order aktif')).toHaveTextContent('4');
  expect(screen.getByLabelText('Anomali terbuka')).toHaveTextContent('2');
  expect(within(await screen.findByRole('list', { name: 'Order per hari' })).getAllByRole('listitem')).toHaveLength(7);
});

it('Stasiun lists each station with its live readings', async () => {
  const { user } = setup();
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  const row = await screen.findByRole('row', { name: /MRT Fatmawati/ });
  expect(row).toHaveTextContent('Online');
  expect(row).toHaveTextContent('92%');
  expect(row).toHaveTextContent('180 W');
  expect(row).toHaveTextContent('29,0 °C');
  expect(row).toHaveTextContent('50%'); // 3 of 6 occupied
  expect(within(screen.getByRole('row', { name: /MRT Cipete Raya/ })).getByText('Offline')).toBeInTheDocument();
});

it('updates live when a station goes offline', async () => {
  const { api, user } = setup();
  await user.click(screen.getByRole('button', { name: 'Stasiun' }));
  const row = await screen.findByRole('row', { name: /MRT Fatmawati/ });
  expect(row).toHaveTextContent('Online');
  api.stationRows[0]!.is_online = false;
  await act(async () => api.emit('stations'));
  expect(await within(screen.getByRole('row', { name: /MRT Fatmawati/ })).findByText('Offline')).toBeInTheDocument();
});

it('Keluar logs out', async () => {
  const { user, onLogout } = setup();
  await user.click(screen.getByRole('button', { name: 'Keluar' }));
  expect(onLogout).toHaveBeenCalled();
});
