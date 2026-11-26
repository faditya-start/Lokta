import type { AccessToken } from '../../api/types';

export type KeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  del(key: string): Promise<void>;
};

/** A saved access QR plus what is needed to list it without the network. */
export type CachedQr = {
  token: AccessToken;
  userId: string;
  code: string;
  stationName: string;
  compartmentNumber: number | null;
};

export type ListedQr = CachedQr & { orderId: string };

const INDEX_KEY = 'lokta.qr.index';
const MAX_ENTRIES = 20;
const entryKey = (orderId: string) => `lokta.qr.${orderId.replace(/[^A-Za-z0-9._-]/g, '_')}`;
const expired = (t: AccessToken) => Date.parse(t.expires_at) <= Date.now();

/**
 * Access QRs kept on the device so they still show without signal (PRD §6.3 Mode 2).
 * Each entry records its owner: a QR is a bearer credential for a locker, so other users
 * never get it back, and logout clears everything. An index of order ids lets screens list
 * saved QRs without the network (secure stores cannot enumerate keys).
 */
export function createQrCache(store: KeyValueStore) {
  const readIndex = async (): Promise<string[]> => {
    try {
      const raw = await store.get(INDEX_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  };
  const writeIndex = (ids: string[]) => store.set(INDEX_KEY, JSON.stringify(ids.slice(0, MAX_ENTRIES)));

  const readEntry = async (orderId: string): Promise<CachedQr | null> => {
    try {
      const raw = await store.get(entryKey(orderId));
      return raw ? (JSON.parse(raw) as CachedQr) : null;
    } catch {
      return null;
    }
  };

  const cache = {
    async save(orderId: string, entry: CachedQr): Promise<void> {
      await store.set(entryKey(orderId), JSON.stringify(entry));
      const ids = (await readIndex()).filter((id) => id !== orderId);
      const kept = [orderId, ...ids];
      for (const dropped of kept.slice(MAX_ENTRIES)) await store.del(entryKey(dropped));
      await writeIndex(kept);
    },

    /** The token for this order, only if it belongs to `userId` and has not expired. */
    async load(orderId: string, userId: string | null): Promise<AccessToken | null> {
      const entry = await readEntry(orderId);
      if (!entry || entry.userId !== userId || expired(entry.token)) return null;
      return entry.token;
    },

    /** Unexpired saved QRs, most recently saved first. */
    async list(): Promise<ListedQr[]> {
      const out: ListedQr[] = [];
      for (const orderId of await readIndex()) {
        const entry = await readEntry(orderId);
        if (entry && !expired(entry.token)) out.push({ ...entry, orderId });
      }
      return out;
    },

    async clear(orderId: string): Promise<void> {
      await store.del(entryKey(orderId));
      await writeIndex((await readIndex()).filter((id) => id !== orderId));
    },

    async keepOnlyUser(userId: string): Promise<void> {
      const keep: string[] = [];
      for (const orderId of await readIndex()) {
        const entry = await readEntry(orderId);
        if (entry?.userId === userId) keep.push(orderId);
        else await store.del(entryKey(orderId));
      }
      await writeIndex(keep);
    },

    async clearAll(): Promise<void> {
      for (const orderId of await readIndex()) await store.del(entryKey(orderId));
      await store.del(INDEX_KEY);
    },
  };
  return cache;
}

export type QrCache = ReturnType<typeof createQrCache>;
