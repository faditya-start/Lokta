import { FakeLoktaApi } from '../src/api/fakeApi';
import type { AccessToken } from '../src/api/types';
import { qrCache } from '../src/features/access/qrCache';
import { resolveAccess } from '../src/features/access/resolveAccess';

const ORDER = 'o-LKT000103';
const token = (v: number, expiresInMs = 3600_000): AccessToken => ({
  token: `lk_cached_v${v}`, qr: `LOKTA:A:lk_cached_v${v}`, expires_at: new Date(Date.now() + expiresInMs).toISOString(), access_version: v,
});

beforeEach(async () => {
  await qrCache.clear(ORDER);
});

it('shows the cached QR when offline', async () => {
  const api = new FakeLoktaApi();
  const saved = token(1);
  await qrCache.save(ORDER, saved);
  api.online = false;
  await expect(resolveAccess(api, ORDER)).resolves.toEqual({ kind: 'qr', token: saved, source: 'cache' });
});

it('says so when offline without a cached QR', async () => {
  const api = new FakeLoktaApi();
  api.online = false;
  await expect(resolveAccess(api, ORDER)).resolves.toEqual({ kind: 'offline_no_cache' });
});

it('refuses a stale cached QR once the order is overdue', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save(ORDER, token(1));
  api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
  await expect(resolveAccess(api, ORDER)).resolves.toEqual({ kind: 'overdue', amountDue: 2000, blocksDue: 1 });
  await expect(qrCache.load(ORDER)).resolves.toBeNull();
});

it('issues a new QR when the access version changed', async () => {
  const api = new FakeLoktaApi();
  await qrCache.save(ORDER, token(1));
  api.accessVersions.set(ORDER, 2);
  const view = await resolveAccess(api, ORDER);
  expect(view).toMatchObject({ kind: 'qr', source: 'live', token: { access_version: 2 } });
  expect(api.calls.filter((c) => c.method === 'issueAccessToken')).toHaveLength(1);
  await expect(qrCache.load(ORDER)).resolves.toMatchObject({ access_version: 2 });
});

it('reuses the cached QR when it is still current', async () => {
  const api = new FakeLoktaApi();
  const saved = token(1);
  await qrCache.save(ORDER, saved);
  await expect(resolveAccess(api, ORDER)).resolves.toEqual({ kind: 'qr', token: saved, source: 'live' });
  expect(api.calls.filter((c) => c.method === 'issueAccessToken')).toHaveLength(0);
});

it('reports a collected order as done and one in transit as not ready', async () => {
  const api = new FakeLoktaApi();
  await expect(resolveAccess(api, 'o-LKT000105')).resolves.toEqual({ kind: 'done' });
  await expect(resolveAccess(api, 'o-LKT000101')).resolves.toEqual({ kind: 'not_ready' });
});

it('expired cache entries load as null', async () => {
  await qrCache.save(ORDER, token(1, -1000));
  await expect(qrCache.load(ORDER)).resolves.toBeNull();
});
