// Native: Expo's recommended localStorage polyfill backed by expo-sqlite (docs: guides/using-supabase).
import 'expo-sqlite/localStorage/install';

export const authStorage = globalThis.localStorage;
