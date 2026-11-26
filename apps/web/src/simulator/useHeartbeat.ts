import { HEARTBEAT_SEC } from '@lokta/shared';
import { useEffect, useState } from 'react';
import type { DeviceApi } from '../device/types';

type Options = { periodMs?: number; retryMs?: number; battery?: number; solar?: number };

/** Reports station liveness now and every `periodMs`; retries faster while failing. */
export function useHeartbeat(
  api: DeviceApi,
  { periodMs = HEARTBEAT_SEC * 1000, retryMs = 5000, battery = 90, solar = 150 }: Options = {},
) {
  const [ok, setOk] = useState(true);
  const [lastOkAt, setLastOkAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const beat = async () => {
      try {
        await api.heartbeat(battery, solar);
        if (cancelled) return;
        setOk(true);
        setLastOkAt(Date.now());
        timer = setTimeout(beat, periodMs);
      } catch {
        if (cancelled) return;
        setOk(false);
        timer = setTimeout(beat, retryMs);
      }
    };

    void beat();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [api, periodMs, retryMs, battery, solar]);

  return { ok, lastOkAt };
}
