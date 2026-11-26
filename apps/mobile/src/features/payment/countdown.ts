import { useEffect, useState } from 'react';

const pad = (n: number) => String(n).padStart(2, '0');

/** mm:ss, never negative. */
export function formatCountdown(msLeft: number): string {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

/** Milliseconds left until `targetIso`, updated every second; null when there is no target. */
export function useCountdown(targetIso: string | null | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [targetIso]);
  return targetIso ? Date.parse(targetIso) - now : null;
}
