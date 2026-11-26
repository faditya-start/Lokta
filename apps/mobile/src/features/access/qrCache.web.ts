import { createQrCache } from './qrCacheCore';

export type { CachedQr, ListedQr } from './qrCacheCore';

// expo-secure-store has no web support; the browser keeps saved QRs in localStorage instead.
export const qrCache = createQrCache({
  get: async (k) => globalThis.localStorage?.getItem(k) ?? null,
  set: async (k, v) => globalThis.localStorage?.setItem(k, v),
  del: async (k) => globalThis.localStorage?.removeItem(k),
});
