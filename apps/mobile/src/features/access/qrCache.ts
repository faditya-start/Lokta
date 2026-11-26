import * as SecureStore from 'expo-secure-store';
import { createQrCache } from './qrCacheCore';

export type { CachedQr, ListedQr } from './qrCacheCore';

export const qrCache = createQrCache({
  get: (k) => SecureStore.getItemAsync(k),
  set: (k, v) => SecureStore.setItemAsync(k, v),
  del: (k) => SecureStore.deleteItemAsync(k),
});
