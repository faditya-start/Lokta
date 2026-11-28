import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@lokta/shared';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { authStorage } from './storage';
import { resolveSupabaseUrl } from './supabaseUrl';

export type LoktaClient = SupabaseClient<Database>;

/** The configured URL, with a loopback host replaced by the laptop the app was loaded from (dev only). */
function defaultUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  const webHost = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hostname : null;
  return resolveSupabaseUrl(envUrl, { hostUri: Constants.expoConfig?.hostUri ?? null, webHost });
}

export function createLoktaClient(
  url: string = defaultUrl(),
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
