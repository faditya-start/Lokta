import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { AdminApi } from './types';

/** Any change on a watched table refreshes the admin queries that read it, plus the summary. */
export function useAdminRealtime(api: AdminApi) {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      api.subscribe((table) => {
        const keys: string[] = table === 'orders' ? ['compartments'] : [table];
        if (table === 'compartments') keys.push('stations');
        if (table === 'anomalies') keys.push('stations');
        for (const k of [...keys, 'summary']) void queryClient.invalidateQueries({ queryKey: ['admin', k] });
      }),
    [api, queryClient],
  );
}
