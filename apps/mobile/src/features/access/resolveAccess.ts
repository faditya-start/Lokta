import { errorCode } from '../../api/errors';
import type { AccessToken, LoktaApi } from '../../api/types';
import { qrCache } from './qrCache';

export type AccessView =
  | { kind: 'qr'; token: AccessToken; source: 'live' | 'cache' }
  | { kind: 'overdue'; amountDue: number; blocksDue: number }
  | { kind: 'not_ready' }
  | { kind: 'done' }
  | { kind: 'offline_no_cache' };

/**
 * What the QR screen should show for an order (PRD §6.3/§6.3a):
 * offline → the cached QR if any; online → ask the server first so a stale cached QR is never
 * shown as valid (overdue → pay; new access version → issue a fresh QR).
 */
export async function resolveAccess(api: LoktaApi, orderId: string): Promise<AccessView> {
  const cached = await qrCache.load(orderId);

  let state;
  try {
    state = await api.accessState(orderId);
  } catch (e) {
    if (errorCode(e) === 'network') return cached ? { kind: 'qr', token: cached, source: 'cache' } : { kind: 'offline_no_cache' };
    throw e;
  }

  // status first: the server's overdue figure is computed from ready_at alone, so a parcel
  // collected after the free period would otherwise still look like it owes a fee
  if (state.status === 'completed' || state.status === 'picked_up') {
    await qrCache.clear(orderId);
    return { kind: 'done' };
  }
  if (state.status !== 'ready_for_pickup' && state.status !== 'overdue') return { kind: 'not_ready' };
  if (state.overdue) {
    await qrCache.clear(orderId);
    return { kind: 'overdue', amountDue: state.amount_due, blocksDue: state.blocks_due };
  }

  if (cached && cached.access_version === state.access_version) return { kind: 'qr', token: cached, source: 'live' };

  const token = await api.issueAccessToken(orderId);
  await qrCache.save(orderId, token);
  return { kind: 'qr', token, source: 'live' };
}
