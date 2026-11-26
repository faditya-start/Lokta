import { FakeDeviceApi } from './fakeApi';
import { DeviceApiError, type UnlockCommand } from './types';

const cmd: UnlockCommand = { id: 'k1', compartment_id: 'c1', purpose: 'pickup', status: 'pending', created_at: '' };

it('delivers emitted commands to subscribers until unsubscribed', () => {
  const api = new FakeDeviceApi();
  const seen: string[] = [];
  const off = api.subscribe('st', { onCommand: (c) => seen.push(c.id), onCompartment: () => {}, onStatus: () => {} });
  api.emitCommand(cmd);
  off();
  api.emitCommand({ ...cmd, id: 'k2' });
  expect(seen).toEqual(['k1']);
  expect(api.subscriberCount).toBe(0);
});

it('fails the next call only, then succeeds', async () => {
  const api = new FakeDeviceApi();
  api.failNext('rotateNonce', new DeviceApiError('network'));
  await expect(api.rotateNonce()).rejects.toMatchObject({ code: 'network' });
  // a failed rotation does not consume a nonce number
  await expect(api.rotateNonce()).resolves.toMatchObject({ nonce: 'n1' });
  await expect(api.rotateNonce()).resolves.toMatchObject({ nonce: 'n2' });
});

it('records calls with arguments', async () => {
  const api = new FakeDeviceApi();
  await api.report('c1', 'door_open');
  expect(api.calls).toContainEqual({ method: 'report', args: ['c1', 'door_open'] });
});

it('answers redeemToken from a queue, defaulting to success', async () => {
  const api = new FakeDeviceApi();
  api.redeemResults = [{ ok: false, code: 'wrong_station' }];
  await expect(api.redeemToken('lk_a')).resolves.toEqual({ ok: false, code: 'wrong_station' });
  await expect(api.redeemToken('lk_b')).resolves.toEqual({ ok: true, orderId: 'o1', compartmentNumber: 1 });
  expect(api.calls).toContainEqual({ method: 'redeemToken', args: ['lk_b'] });
});
