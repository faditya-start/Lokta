import { FakeLoktaApi } from '../../src/api/fakeApi';

it('rejects every call with network while offline', async () => {
  const api = new FakeLoktaApi();
  api.online = false;
  await expect(api.getBalance()).rejects.toMatchObject({ code: 'network' });
});

it('counts wrong PIN attempts and returns a single-use ticket for the right PIN', async () => {
  const api = new FakeLoktaApi();
  await expect(api.verifyPin('000000')).resolves.toEqual({ ok: false, error: 'invalid_pin', attempts_left: 4 });
  const ok = await api.verifyPin('123456');
  expect(ok.ok).toBe(true);
});

it('fails the next call only', async () => {
  const api = new FakeLoktaApi();
  api.failNext('getBalance', 'boom');
  await expect(api.getBalance()).rejects.toMatchObject({ code: 'boom' });
  await expect(api.getBalance()).resolves.toBe(150000);
});

it('pays an order with a ticket and debits the balance', async () => {
  const api = new FakeLoktaApi();
  const order = await api.createOrder({ stationId: api.stations[0]!.stationId, size: 'M', packageRef: 'RESI-9' });
  const pin = await api.verifyPin('123456');
  if (!pin.ok) throw new Error('pin');
  await api.payOrder(order.id, 'lokta_credit', pin.ticket);
  expect(await api.getBalance()).toBe(150000 - order.total);
  expect((await api.getOrder(order.id)).status).toBe('awaiting_dropoff');
  await expect(api.payOrder(order.id, 'lokta_credit', pin.ticket)).rejects.toMatchObject({ code: 'invalid_status' });
});

it('notifies subscribers of order changes', () => {
  const api = new FakeLoktaApi();
  const seen: string[] = [];
  const off = api.subscribeUser('u', { onOrderChange: (id) => seen.push(id), onNotification: () => {} });
  api.emitOrderChange('o1');
  off();
  api.emitOrderChange('o2');
  expect(seen).toEqual(['o1']);
});

describe('courier', () => {
  const courier = () => {
    const api = new FakeLoktaApi();
    api.profile.role = 'courier';
    return api;
  };

  it('lists drop-off tasks with station coordinates', async () => {
    const tasks = await courier().courierTasks();
    expect(tasks.map((t) => t.code)).toEqual(['LKT000101', 'LKT000102']);
    expect(tasks[0]!.station).toMatchObject({ name: 'MRT Fatmawati', lat: -6.29245, lng: 106.79295 });
  });

  it('picks up once, and refuses an order another courier took', async () => {
    const api = courier();
    await api.courierPickup('o-LKT000101');
    expect((await api.getOrder('o-LKT000101')).status).toBe('in_transit');
    await expect(api.courierPickup('o-LKT000101')).rejects.toMatchObject({ code: 'invalid_status' });
    api.couriers.set('o-LKT000102', 'someone-else');
    api.order('LKT000102').status = 'awaiting_dropoff';
    await expect(api.courierPickup('o-LKT000102')).rejects.toMatchObject({ code: 'order_taken' });
  });

  it('moves a parcel that does not fit to the next size up', async () => {
    const api = courier();
    api.order('LKT000101').size = 'S';
    await expect(api.reportProblem('o-LKT000101', 'parcel_too_big')).resolves.toMatchObject({ status: 'moved', size: 'M' });
  });

  it('reports no replacement when no larger size exists', async () => {
    const api = courier();
    api.order('LKT000101').size = 'L';
    await expect(api.reportProblem('o-LKT000101', 'parcel_too_big')).resolves.toEqual({ status: 'no_replacement' });
  });
});
