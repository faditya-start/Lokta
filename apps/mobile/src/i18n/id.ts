export const id = {
  'common.lokta_credit': 'LOKTA Credit',
  'common.station_pickup': 'LOKTA Station Pickup',
  'common.loading': 'Memuat…',
  'common.retry': 'Coba lagi',
  'common.cancel': 'Batal',
  'common.save': 'Simpan',
  'common.back': 'Kembali',
  'home.greeting': 'Halo, {name}',
} as const;

export type TKey = keyof typeof id;
