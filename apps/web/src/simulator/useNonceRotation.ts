import { STATION_QR_ROTATE_SEC } from '@lokta/shared';
import { useEffect, useState } from 'react';
import type { DeviceApi, NonceInfo } from '../device/types';

type Options = { periodMs?: number; retryMs?: number };

/** Rotates the kiosk QR now and every `periodMs`; on failure keeps the last code and retries. */
export function useNonceRotation(api: DeviceApi, { periodMs = STATION_QR_ROTATE_SEC * 1000, retryMs = 5000 }: Options = {}) {
  const [nonce, setNonce] = useState<NonceInfo | null>(null);
  const [failing, setFailing] = useState(false);
  const [rotatedAt, setRotatedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const rotate = async () => {
      try {
        const next = await api.rotateNonce();
        if (cancelled) return;
        setNonce(next);
        setFailing(false);
        const at = Date.now();
        setRotatedAt(at);
        setNow(at);
        timer = setTimeout(rotate, periodMs);
      } catch {
        if (cancelled) return;
        setFailing(true);
        timer = setTimeout(rotate, retryMs);
      }
    };

    void rotate();
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [api, periodMs, retryMs]);

  const total = Math.round(periodMs / 1000);
  const elapsed = rotatedAt === null ? 0 : Math.floor((now - rotatedAt) / 1000);
  return { nonce, failing, secondsLeft: Math.max(0, total - elapsed) };
}
