import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';
import { authStorage } from './storage';

export type LoktaClient = SupabaseClient<Database>;

export function createLoktaClient(
  url: string = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  key: string = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
): LoktaClient {
  return createClient<Database>(url, key, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
}
