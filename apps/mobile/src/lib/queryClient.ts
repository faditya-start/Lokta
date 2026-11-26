import { QueryClient } from '@tanstack/react-query';

export function createQueryClient() {
  const testing = process.env.NODE_ENV === 'test';
  return new QueryClient({
    defaultOptions: {
      queries: { retry: testing ? false : 1, staleTime: testing ? 0 : 15_000, gcTime: testing ? Infinity : 5 * 60_000 },
      mutations: { retry: false },
    },
  });
}
