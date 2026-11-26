const pad = (n: number) => String(n).padStart(2, '0');

/** Rp150.000 — dots as thousand separators, no decimals. */
export function formatRupiah(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const digits = String(Math.abs(Math.round(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp${digits}`;
}

/** 09:05 in the device's local time. */
export function formatTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const MONTHS_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** 26 November 2026 */
export function formatDate(iso: string | Date, lang: 'id' | 'en' = 'id'): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getDate()} ${(lang === 'en' ? MONTHS_EN : MONTHS_ID)[d.getMonth()]} ${d.getFullYear()}`;
}

/** 26 Nov 2026, 09:05 */
export function formatDateTime(iso: string | Date, lang: 'id' | 'en' = 'id'): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  const month = (lang === 'en' ? MONTHS_EN : MONTHS_ID)[d.getMonth()]!.slice(0, 3);
  return `${d.getDate()} ${month} ${d.getFullYear()}, ${formatTime(d)}`;
}

/** 450 m / 1,2 km */
export function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 100) * 10} m`;
  return `${km.toFixed(1).replace('.', ',')} km`;
}
