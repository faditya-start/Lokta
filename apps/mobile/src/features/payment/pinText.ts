import type { VerifyPinResult } from '../../api/types';
import { t } from '../../i18n';
import { formatTime } from '../../lib/format';

/** User-facing text for a failed verify_pin result. */
export function pinFailureText(result: Exclude<VerifyPinResult, { ok: true }>): string {
  switch (result.error) {
    case 'invalid_pin':
      return t('pin.wrong', { n: result.attempts_left });
    case 'pin_locked':
      return t('pin.locked', { time: formatTime(result.locked_until) });
    case 'pin_not_set':
      return t('pin.not_set');
  }
}
