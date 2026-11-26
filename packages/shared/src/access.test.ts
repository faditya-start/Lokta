import { expect, it } from 'vitest';
import { ACCESS_ERROR_CODES, accessErrorCopy, isAccessErrorCode } from './access';

it('has a title for every access error code', () => {
  for (const code of ACCESS_ERROR_CODES) expect(accessErrorCopy[code].title).toBeTruthy();
});

it('recognises access error codes only', () => {
  expect(isAccessErrorCode('access_revoked')).toBe(true);
  expect(isAccessErrorCode('forbidden')).toBe(false);
});

it('uses the agreed kiosk wording', () => {
  expect(accessErrorCopy.overdue_fee_unpaid).toEqual({
    title: 'Biaya penyimpanan tambahan belum dibayar',
    hint: 'Bayar di aplikasi LOKTA untuk mendapatkan QR baru',
  });
  expect(accessErrorCopy.access_revoked.title).toBe('QR ini sudah tidak berlaku');
  expect(accessErrorCopy.already_picked_up.hint).toBeNull();
});
