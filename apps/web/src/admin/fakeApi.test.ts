import { FakeAdminApi } from './fakeApi';
import { AdminApiError } from './types';

it('refuses maintenance on a reserved compartment, like the server', async () => {
  const api = new FakeAdminApi();
  const reserved = api.compartments.find((c) => c.status === 'reserved')!;
  await expect(api.setMaintenance(reserved.id, true, 'x')).rejects.toEqual(new AdminApiError('compartment_in_use'));
});

it('refuses a remote unlock without a reason', async () => {
  const api = new FakeAdminApi();
  await expect(api.unlock(api.compartments[0]!.id, '  ')).rejects.toEqual(new AdminApiError('reason_required'));
});

it('adds compartments after the highest number', async () => {
  const api = new FakeAdminApi();
  expect(await api.addCompartments(api.stationRows[0]!.id, 'M', 2)).toBe(7);
});

it('failNext makes the next call throw that code', async () => {
  const api = new FakeAdminApi();
  api.failNext('summary', 'network');
  await expect(api.summary()).rejects.toEqual(new AdminApiError('network'));
  await expect(api.summary()).resolves.toMatchObject({ stations_total: 2 });
});
