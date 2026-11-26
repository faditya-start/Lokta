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
