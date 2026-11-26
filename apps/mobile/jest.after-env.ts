import { configure } from '@testing-library/react-native';

// Full-app router renders run in parallel workers; the default 1 s wait for findBy*/waitFor
// is too tight under load and made screen tests flaky.
configure({ asyncUtilTimeout: 5000 });

// Native installs a localStorage polyfill (expo-sqlite); the test environment has none.
if (!globalThis.localStorage) {
  const data = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, String(v)),
      removeItem: (k: string) => void data.delete(k),
      clear: () => data.clear(),
      key: (i: number) => [...data.keys()][i] ?? null,
      get length() {
        return data.size;
      },
    },
  });
}
beforeEach(() => globalThis.localStorage.clear());
