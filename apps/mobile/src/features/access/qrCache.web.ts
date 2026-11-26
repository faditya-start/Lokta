import type { AccessToken } from '../../api/types';

// expo-secure-store has no web support; the browser keeps the QR in localStorage instead.
const key = (orderId: string) => `lokta.qr.${orderId}`;

export const qrCache = {
  async save(orderId: string, token: AccessToken): Promise<void> {
    globalThis.localStorage?.setItem(key(orderId), JSON.stringify(token));
  },

  async load(orderId: string): Promise<AccessToken | null> {
    const raw = globalThis.localStorage?.getItem(key(orderId));
    if (!raw) return null;
    try {
      const token = JSON.parse(raw) as AccessToken;
      return Date.parse(token.expires_at) <= Date.now() ? null : token;
    } catch {
      return null;
    }
  },

  async clear(orderId: string): Promise<void> {
    globalThis.localStorage?.removeItem(key(orderId));
  },
};
