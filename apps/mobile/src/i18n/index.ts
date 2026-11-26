import { useSyncExternalStore } from 'react';
import { en } from './en';
import { id, type TKey } from './id';

export type { TKey } from './id';
export type Language = 'id' | 'en';

let current: Language = 'id';
const listeners = new Set<() => void>();

export function setLanguage(lang: Language) {
  if (lang === current) return;
  current = lang;
  listeners.forEach((l) => l());
}

export function getLanguage(): Language {
  return current;
}

/** Translate a key; English falls back to Indonesian per key. `{name}` placeholders are filled from vars. */
export function t(key: TKey, vars?: Record<string, string | number>): string {
  const template = (current === 'en' ? en[key] : undefined) ?? id[key];
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in vars ? String(vars[name]) : match));
}

/** Re-renders the caller when the language changes. */
export function useT() {
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
  return t;
}
