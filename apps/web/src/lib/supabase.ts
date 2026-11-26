import { createClient, type SupabaseClient, type SupabaseClientOptions } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';

export type LoktaClient = SupabaseClient<Database>;

/**
 * Each simulator tab keeps its session in memory: tabs share localStorage, so a persisted
 * session would let one tab's sign-out (or token refresh) knock out another tab's station.
 */
export const simulatorClientOptions = {
  auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false },
} satisfies SupabaseClientOptions<'public'>;

export function createLoktaClient(
  url: string = import.meta.env.VITE_SUPABASE_URL,
  key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  options: SupabaseClientOptions<'public'> = simulatorClientOptions,
): LoktaClient {
  return createClient<Database>(url, key, options);
}
