import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { getApi } from '../../lib/apiInstance';

export const DOOR_HINT_AFTER_MS = 60_000;

/**
 * After an unlock: 'open' until the order shows as collected (pushed by realtime), then 'done'.
 * `slow` turns true when the door has been open for a minute without the parcel being taken.
 */
export function useUnlockStatus(orderId: string | null) {
  const order = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => getApi().getOrder(orderId!),
    enabled: orderId !== null,
  });
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    setSlow(false);
    if (!orderId) return;
    const timer = setTimeout(() => setSlow(true), DOOR_HINT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [orderId]);

  const done = order.data?.status === 'completed' || order.data?.status === 'picked_up';
  return { status: done ? ('done' as const) : ('open' as const), slow: slow && !done };
}
