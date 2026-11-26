import type { Profile } from '../api/types';

type AppRole = Profile['role'];

// The (app) layout routes by role, but the profile cannot load on an offline cold start.
// Remembering the last role keeps that path open (customers still reach their saved QR).
const KEY = 'lokta.lastRole';

function store(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function rememberRole(role: AppRole): void {
  try {
    store()?.setItem(KEY, role);
  } catch {}
}

/** Last role seen on this device; customer when unknown (the only offline flow). */
export function lastRole(): AppRole {
  try {
    const v = store()?.getItem(KEY);
    if (v === 'customer' || v === 'courier' || v === 'admin' || v === 'device') return v;
  } catch {}
  return 'customer';
}

export function forgetRole(): void {
  try {
    store()?.removeItem(KEY);
  } catch {}
}
