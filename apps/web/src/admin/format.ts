import { copy } from '../copy';
import { AdminApiError } from './types';

const id = 'id-ID';
export const pct = (ratio: number) => `${Math.round(ratio * 100)}%`;
export const celsius = (c: number | null) =>
  c === null ? '—' : `${c.toLocaleString(id, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C`;
export const watt = (w: number | null) => (w === null ? '—' : `${w} W`);
export const battery = (b: number | null) => (b === null ? '—' : `${b}%`);
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString(id, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** User-facing text for an AdminApi error. */
export function adminError(error: unknown): string {
  const code = error instanceof AdminApiError ? error.code : 'unknown';
  return copy.admin.errors[code] ?? copy.admin.errors.unknown!;
}
