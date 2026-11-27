import { useEffect, useRef, useState } from 'react';
import { copy } from '../../copy';
import { ShopApiError, type JourneyStop, type ShopApi } from '../types';

type Props = { api: ShopApi; orderId: string; code: string; stationName: string; onNew: () => void };

export function OrderPage({ api, orderId, code, stationName, onNew }: Props) {
  const t = copy.shop;
  const [stops, setStops] = useState<JourneyStop[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // a ref, not state: a double click must not send two steps
  const inFlight = useRef(false);

  useEffect(() => {
    let alive = true;
    api.journey(orderId).then((s) => alive && setStops(s), () => {});
    return () => {
      alive = false;
    };
  }, [api, orderId]);

  async function step() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await api.advance(orderId);
      setStops(await api.journey(orderId));
    } catch (e) {
      const code = e instanceof ShopApiError ? e.code : 'unknown';
      setMessage(t.errors[code] ?? t.errors.unknown!);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="rounded-xl bg-white p-6 text-center shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">{t.orderTitle}</h2>
        <p className="mt-2 text-sm text-slate-500">{t.orderCode}</p>
        <p className="text-3xl font-bold tracking-wider text-slate-900">{code}</p>
        <p className="mt-1 text-slate-600">{t.stationPickup} · {stationName}</p>
        <p className="mt-3 font-medium text-emerald-700">{t.trackInApp}</p>
      </div>

      <div className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <h3 className="font-semibold text-slate-900">{t.journey}</h3>
        <ol className="space-y-1 text-sm">
          {stops.map((s, i) => (
            <li key={i} className="flex justify-between">
              <span>{s.label}</span>
              <span className="text-slate-500">{new Date(s.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
            </li>
          ))}
        </ol>
        {message && <p role="status" className="text-sm font-medium text-amber-700">{message}</p>}
        <button onClick={() => void step()} disabled={busy} className="w-full rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40">
          {t.simulate}
        </button>
      </div>
      <button onClick={onNew} className="text-sm font-semibold text-slate-600">{t.newOrder}</button>
    </section>
  );
}
