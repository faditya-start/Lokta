import { createSupabaseLoktaApi } from '../api/supabaseApi';
import type { LoktaApi } from '../api/types';
import { createLoktaClient } from './supabase';

let instance: LoktaApi | null = null;

/** The app-wide LoktaApi: Supabase by default, replaceable in tests. */
export function getApi(): LoktaApi {
  instance ??= createSupabaseLoktaApi(createLoktaClient());
  return instance;
}

export function setApi(api: LoktaApi) {
  instance = api;
}
