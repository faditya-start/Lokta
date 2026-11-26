export const id = {
  'common.lokta_credit': 'LOKTA Credit',
  'common.station_pickup': 'LOKTA Station Pickup',
  'common.loading': 'Memuat…',
  'common.retry': 'Coba lagi',
  'common.cancel': 'Batal',
  'common.save': 'Simpan',
  'common.back': 'Kembali',
  'home.greeting': 'Halo, {name}',

  'errors.no_compartment_available': 'Loker ukuran ini sedang penuh di stasiun tersebut',
  'errors.station_offline': 'Stasiun sedang offline',
  'errors.reservation_expired': 'Waktu pembayaran habis',
  'errors.insufficient_balance': 'Saldo LOKTA Credit tidak cukup',
  'errors.invalid_pin_ticket': 'Sesi PIN berakhir, masukkan lagi',
  'errors.promo_exhausted': 'Kuota promo sudah habis',
  'errors.qr_expired': 'Kode sudah berganti, pindai ulang',
  'errors.no_eligible_order': 'Tidak ada paket Anda di loker ini',
  'errors.invalid_status': 'Status order tidak memungkinkan aksi ini',
  'errors.nothing_due': 'Tidak ada biaya yang perlu dibayar',
  'errors.invalid_credentials': 'Email atau password salah',
  'errors.email_taken': 'Email sudah terdaftar',
  'errors.network': 'Tidak ada koneksi internet',
  'errors.forbidden': 'Akses ditolak',
  'errors.unknown': 'Terjadi kesalahan, coba lagi',
} as const;

export type TKey = keyof typeof id;
