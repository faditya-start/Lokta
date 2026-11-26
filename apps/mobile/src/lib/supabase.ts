import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';
import { AppState, Platform } from 'react-native';
import { authStorage } from './storage';

export type LoktaClient = SupabaseClient<Database>;

export function createLoktaClient(
  url: string = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  key: string = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
): LoktaClient {
  const client = createClient<Database>(url, key, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  // Supabase React Native guide: refresh tokens only while the app is in the foreground, so a
  // returning user gets a fresh session (instead of an expired one) as soon as there is signal.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    });
  }
  return client;
}
