import { FakeLoktaApi } from '../src/api/fakeApi';
import { LoktaApiError, type AccessToken } from '../src/api/types';
import { qrCache, type CachedQr } from '../src/features/access/qrCache';
import { resolveAccess } from '../src/features/access/resolveAccess';

const ORDER = 'o-LKT000103';
const USER = 'ac000000-0000-4000-8000-000000000001';
const token = (v: number, expiresInMs = 3600_000): AccessToken => ({
  token: `lk_cached_v${v}`, qr: `LOKTA:A:lk_cached_v${v}`, expires_at: new Date(Date.now() + expiresInMs).toISOString(), access_version: v,
});
const entry = (t: AccessToken, userId = USER): CachedQr => ({ token: t, userId, code: 'LKT000103', stationName: 'MRT Fatmawati', compartmentNumber: 1 });

beforeEach(async () => {
  await qrCache.clearAll();
});

describe('qrCache', () => {
  it('lists saved QRs with their order details, newest first, skipping expired ones', async () => {
    await qrCache.save('o-a', { ...entry(token(1)), code: 'LKT-A' });
    await qrCache.save('o-b', { ...entry(token(1, -1000)), code: 'LKT-B' });
    await qrCache.save('o-c', { ...entry(token(1)), code: 'LKT-C' });
    const list = await qrCache.list();
    expect(list.map((e) => e.code)).toEqual(['LKT-C', 'LKT-A']);
    expect(list[0]).toMatchObject({ orderId: 'o-c', stationName: 'MRT Fatmawati', compartmentNumber: 1 });
  });

  it('never returns another user’s QR', async () => {
    await qrCache.save(ORDER, entry(token(1), 'someone-else'));
    await expect(qrCache.load(ORDER, USER)).resolves.toBeNull();
  });

  it('drops other users’ QRs when a different user signs in', async () => {
    await qrCache.save('o-mine', entry(token(1), USER));
    await qrCache.save('o-theirs', entry(token(1), 'someone-else'));
    await qrCache.keepOnlyUser(USER);
    expect((await qrCache.list()).map((e) => e.orderId)).toEqual(['o-mine']);
  });

  it('clears everything on logout', async () => {
    await qrCache.save(ORDER, entry(token(1)));
    await qrCache.clearAll();
    await expect(qrCache.list()).resolves.toEqual([]);
    await expect(qrCache.load(ORDER, USER)).resolves.toBeNull();
  });

  it('expired entries load as null', async () => {
    await qrCache.save(ORDER, entry(token(1, -1000)));
    await expect(qrCache.load(ORDER, USER)).resolves.toBeNull();
  });
});

describe('resolveAccess', () => {
  it('shows the cached QR when offline', async () => {
    const api = new FakeLoktaApi();
    const saved = token(1);
    await qrCache.save(ORDER, entry(saved));
    api.online = false;
    await expect(resolveAccess(api, ORDER, USER)).resolves.toEqual({ kind: 'qr', token: saved, source: 'cache' });
  });

  it('says so when offline without a cached QR', async () => {
    const api = new FakeLoktaApi();
    api.online = false;
    await expect(resolveAccess(api, ORDER, USER)).resolves.toEqual({ kind: 'offline_no_cache' });
  });

  it('refuses a stale cached QR once the order is overdue', async () => {
    const api = new FakeLoktaApi();
    await qrCache.save(ORDER, entry(token(1)));
    api.order('LKT000103').ready_at = new Date(Date.now() - 25 * 3600_000).toISOString();
    await expect(resolveAccess(api, ORDER, USER)).resolves.toEqual({ kind: 'overdue', amountDue: 2000, blocksDue: 1 });
    await expect(qrCache.load(ORDER, USER)).resolves.toBeNull();
  });

  it('issues a new QR when the access version changed and stores its details', async () => {
    const api = new FakeLoktaApi();
    await qrCache.save(ORDER, entry(token(1)));
    api.accessVersions.set(ORDER, 2);
    const view = await resolveAccess(api, ORDER, USER);
    expect(view).toMatchObject({ kind: 'qr', source: 'live', token: { access_version: 2 } });
    expect((await qrCache.list())[0]).toMatchObject({ orderId: ORDER, code: 'LKT000103', stationName: 'MRT Fatmawati', userId: USER });
  });

  it('reuses the cached QR when it is still current', async () => {
    const api = new FakeLoktaApi();
    const saved = token(1);
    await qrCache.save(ORDER, entry(saved));
    await expect(resolveAccess(api, ORDER, USER)).resolves.toEqual({ kind: 'qr', token: saved, source: 'live' });
    expect(api.calls.filter((c) => c.method === 'issueAccessToken')).toHaveLength(0);
  });

  it('does not fall back to a QR known to be stale when renewing fails offline', async () => {
    const api = new FakeLoktaApi();
    await qrCache.save(ORDER, entry(token(1)));
    api.accessVersions.set(ORDER, 2);
    api.failNext('issueAccessToken', 'network');
    await expect(resolveAccess(api, ORDER, USER)).resolves.toEqual({ kind: 'renew_offline' });
  });

  it('shows the pay card when the window closes between the state check and issuing', async () => {
    const api = new FakeLoktaApi();
    api.failNext('issueAccessToken', 'overdue_fee_unpaid');
    api.order('LKT000103').ready_at = new Date(Date.now() - 23.99 * 3600_000).toISOString();
    const view = await resolveAccess(api, ORDER, USER);
    expect(view.kind === 'overdue' || view.kind === 'qr').toBe(true);
    expect(view.kind).not.toBe('error');
  });

  it('reports a collected order as done and one in transit as not ready', async () => {
    const api = new FakeLoktaApi();
    await expect(resolveAccess(api, 'o-LKT000105', USER)).resolves.toEqual({ kind: 'done' });
    await expect(resolveAccess(api, 'o-LKT000101', USER)).resolves.toEqual({ kind: 'not_ready' });
  });

  it('rethrows non-network server errors instead of showing a cached QR', async () => {
    const api = new FakeLoktaApi();
    await qrCache.save(ORDER, entry(token(1)));
    api.failNext('accessState', 'forbidden');
    await expect(resolveAccess(api, ORDER, USER)).rejects.toBeInstanceOf(LoktaApiError);
  });
});
