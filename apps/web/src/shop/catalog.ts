/** Generic demo shop (PRD ECO-1): no marketplace's name or look. */
export const SHOP_NAME = 'Toko Contoh LOKTA';

export const PRODUCTS = [
  { id: 'botol', name: 'Botol Minum 600 ml', price: 45_000 },
  { id: 'kaus', name: 'Kaus Polos', price: 79_000 },
  { id: 'buku', name: 'Buku Catatan A5', price: 25_000 },
  { id: 'earphone', name: 'Earphone Kabel', price: 60_000 },
] as const;

/** Where the shop ranks stations from (same demo point as the app: Jakarta Selatan). */
export const SHOP_LOCATION = { lat: -6.2615, lng: 106.8106 };

export const rupiah = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
