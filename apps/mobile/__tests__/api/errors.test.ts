import { errorMessage } from '../../src/api/errors';
import { LoktaApiError } from '../../src/api/types';
import { setLanguage } from '../../src/i18n';

beforeEach(() => setLanguage('id'));

it('uses the shared kiosk copy for access errors', () => {
  expect(errorMessage(new LoktaApiError('overdue_fee_unpaid'))).toBe('Biaya penyimpanan tambahan belum dibayar');
});

it('translates known business errors', () => {
  expect(errorMessage(new LoktaApiError('insufficient_balance'))).toBe('Saldo LOKTA Credit tidak cukup');
  expect(errorMessage(new LoktaApiError('network'))).toBe('Tidak ada koneksi internet');
});

it('falls back to a generic message', () => {
  expect(errorMessage(new LoktaApiError('something_new'))).toBe('Terjadi kesalahan, coba lagi');
  expect(errorMessage(new Error('boom'))).toBe('Terjadi kesalahan, coba lagi');
});
