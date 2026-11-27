import { isAccessErrorCode } from '@lokta/shared';
import { t, type TKey } from '../i18n';
import { LoktaApiError } from './types';

const KNOWN = new Set([
  'no_compartment_available', 'station_offline', 'reservation_expired', 'insufficient_balance',
  'invalid_pin_ticket', 'promo_exhausted', 'qr_expired', 'no_eligible_order', 'invalid_status',
  'nothing_due', 'invalid_credentials', 'email_taken', 'network', 'forbidden', 'order_taken', 'invalid_kind', 'door_open', 'compartment_unavailable', 'reason_required', 'compartment_in_use', 'already_resolved', 'not_found',
]);

/** User-facing text for any error thrown by LoktaApi (or anything else). */
export function errorMessage(error: unknown): string {
  if (error instanceof LoktaApiError) {
    if (isAccessErrorCode(error.code)) return t(`access.${error.code}` as TKey);
    if (KNOWN.has(error.code)) return t(`errors.${error.code}` as TKey);
  }
  return t('errors.unknown');
}

export function errorCode(error: unknown): string | null {
  return error instanceof LoktaApiError ? error.code : null;
}
