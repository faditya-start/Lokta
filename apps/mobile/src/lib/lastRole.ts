import type { Profile } from '../api/types';

type AppRole = Profile['role'];

// The (app) layout routes by role, but the profile cannot load on an offline cold start.
// Remembering the last role (per user) keeps that path open: customers still reach their saved QR.
const KEY = 'lokta.lastRole';
const ROLES: readonly AppRole[] = ['customer', 'courier', 'admin', 'device'];

function store(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function rememberRole(userId: string, role: AppRole): void {
  try {
    store()?.setItem(KEY, JSON.stringify({ userId, role }));
  } catch {}
}

/** Last role this user had on this device; customer when unknown or saved for someone else. */
export function lastRole(userId: string | null): AppRole {
  try {
    const saved = JSON.parse(store()?.getItem(KEY) ?? 'null') as { userId?: string; role?: AppRole } | null;
    if (userId && saved?.userId === userId && saved.role && ROLES.includes(saved.role)) return saved.role;
  } catch {}
  return 'customer';
}

export function forgetRole(): void {
  try {
    store()?.removeItem(KEY);
  } catch {}
}
