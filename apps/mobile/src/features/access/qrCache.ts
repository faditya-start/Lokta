import * as SecureStore from 'expo-secure-store';
import type { AccessToken } from '../../api/types';

const key = (orderId: string) => `lokta.qr.${orderId.replace(/[^A-Za-z0-9._-]/g, '_')}`;

/** Last issued access QR per order, kept on the device so it still shows without signal. */
export const qrCache = {
  async save(orderId: string, token: AccessToken): Promise<void> {
    await SecureStore.setItemAsync(key(orderId), JSON.stringify(token));
  },

  /** Null when nothing is cached or the cached QR is past its expiry. */
  async load(orderId: string): Promise<AccessToken | null> {
    const raw = await SecureStore.getItemAsync(key(orderId));
    if (!raw) return null;
    try {
      const token = JSON.parse(raw) as AccessToken;
      if (Date.parse(token.expires_at) <= Date.now()) return null;
      return token;
    } catch {
      return null;
    }
  },

  async clear(orderId: string): Promise<void> {
    await SecureStore.deleteItemAsync(key(orderId));
  },
};
