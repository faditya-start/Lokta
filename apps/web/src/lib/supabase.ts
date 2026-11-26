import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';

export type LoktaClient = SupabaseClient<Database>;

export function createLoktaClient(
  url: string = import.meta.env.VITE_SUPABASE_URL,
  key: string = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  options?: Parameters<typeof createClient>[2],
): LoktaClient {
  return createClient<Database>(url, key, options);
}
