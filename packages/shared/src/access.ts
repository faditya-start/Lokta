/** Business error codes the server returns when a customer QR (Mode 2) or pickup is refused. */
export const ACCESS_ERROR_CODES = [
  'overdue_fee_unpaid',
  'access_revoked',
  'wrong_station',
  'invalid_token',
  'already_picked_up',
  'not_ready',
] as const;

export type AccessErrorCode = (typeof ACCESS_ERROR_CODES)[number];

export function isAccessErrorCode(code: string): code is AccessErrorCode {
  return (ACCESS_ERROR_CODES as readonly string[]).includes(code);
}

/** Kiosk and app wording (Bahasa Indonesia) for each refusal. */
export const accessErrorCopy: Record<AccessErrorCode, { title: string; hint: string | null }> = {
  overdue_fee_unpaid: {
    title: 'Biaya penyimpanan tambahan belum dibayar',
    hint: 'Bayar di aplikasi LOKTA untuk mendapatkan QR baru',
  },
  access_revoked: { title: 'QR ini sudah tidak berlaku', hint: 'Tampilkan QR terbaru dari aplikasi LOKTA' },
  wrong_station: { title: 'Paket ini tidak berada di stasiun ini', hint: 'Cek lokasi loker di detail order' },
  invalid_token: { title: 'QR tidak dikenali', hint: 'Gunakan QR akses dari aplikasi LOKTA' },
  already_picked_up: { title: 'Paket sudah diambil', hint: null },
  not_ready: { title: 'Paket belum masuk loker', hint: 'Tunggu notifikasi paket siap diambil' },
};
