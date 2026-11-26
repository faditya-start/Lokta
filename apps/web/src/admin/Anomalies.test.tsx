import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminApp } from './AdminApp';
import { FakeAdminApi } from './fakeApi';

async function openAnomalies() {
  const api = new FakeAdminApi();
  const user = userEvent.setup();
  render(<AdminApp api={api} onLogout={() => {}} />);
  await user.click(screen.getByRole('button', { name: 'Anomali' }));
  await screen.findByRole('heading', { name: 'Anomali' });
  return { api, user };
}

it('lists open anomalies, critical ones marked', async () => {
  await openAnomalies();
  const rows = await screen.findAllByRole('row', { name: /MRT Fatmawati/ });
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent('Loker offline');
  expect(within(rows[0]!).getByText('Kritis')).toBeInTheDocument();
  expect(rows[1]).toHaveTextContent('Paket tidak muat');
  expect(rows[1]).toHaveTextContent('#4');
});

it('resolving with a note removes it from the open list and shows it under all', async () => {
  const { api, user } = await openAnomalies();
  const row = (await screen.findAllByRole('row', { name: /MRT Fatmawati/ }))[0]!;
  await user.click(within(row).getByRole('button', { name: 'Selesaikan' }));
  const dialog = await screen.findByRole('dialog');
  await user.type(within(dialog).getByLabelText('Catatan (opsional)'), 'Sudah dicek');
  await user.click(within(dialog).getByRole('button', { name: 'Selesaikan' }));
  expect(api.calls).toContainEqual({ method: 'resolveAnomaly', args: ['an-1', 'Sudah dicek'] });
  expect(await screen.findAllByRole('row', { name: /MRT Fatmawati/ })).toHaveLength(1);

  await user.click(screen.getByRole('button', { name: 'Semua' }));
  const all = await screen.findAllByRole('row', { name: /MRT Fatmawati/ });
  expect(all).toHaveLength(2);
  expect(all.find((r) => r.textContent?.includes('Loker offline'))).toHaveTextContent('Selesai');
});
