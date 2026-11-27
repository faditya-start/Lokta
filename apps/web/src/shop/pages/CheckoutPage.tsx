import { rankStations, sizeForItemCount } from '@lokta/shared';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { copy } from '../../copy';
import { rupiah, SHOP_LOCATION } from '../catalog';
import { ShopApiError, type CartItem, type ShopApi, type ShopStation } from '../types';

type Props = {
  api: ShopApi;
  cart: CartItem[];
  onBack: () => void;
  onPlaced: (order: { orderId: string; code: string; stationName: string }) => void;
};

const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-slate-900 focus:outline-none';
const errorText = (e: unknown) => copy.shop.errors[e instanceof ShopApiError ? e.code : 'unknown'] ?? copy.shop.errors.unknown!;

/**
 * Account first, then station and payment: station availability is only served to signed-in
 * users (station_availability is not granted to anon), and the order belongs to that account.
 */
export function CheckoutPage({ api, cart, onBack, onPlaced }: Props) {
  const t = copy.shop;
  const size = sizeForItemCount(cart.reduce((n, i) => n + i.qty, 0));
  const [signedIn, setSignedIn] = useState(false);
  const [stations, setStations] = useState<ShopStation[]>([]);
  const [stationId, setStationId] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    api.stations(size).then(
      (rows) => alive && setStations(rows),
      (e) => alive && setError(errorText(e)),
    );
    return () => {
      alive = false;
    };
  }, [api, size, signedIn]);

  // AI Locker Advisor (PRD §9): eligible stations by score, then the rest (offline / full) disabled
  const ranked = useMemo(() => {
    const scores = rankStations(SHOP_LOCATION, stations, undefined, stations.length);
    const byId = new Map(scores.map((s) => [s.stationId, s]));
    const eligible = scores.map((s) => stations.find((x) => x.stationId === s.stationId)!);
    const rest = stations.filter((s) => !byId.has(s.stationId));
    return { list: [...eligible, ...rest], byId, topId: scores[0]?.stationId ?? null };
  }, [stations]);

  useEffect(() => {
    if (stationId === null && ranked.topId) setStationId(ranked.topId);
  }, [ranked.topId, stationId]);

  async function signInSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.signIn(email.trim(), password);
      if ((await api.currentRole()) !== 'customer') {
        await api.signOut().catch(() => {});
        throw new ShopApiError('not_customer');
      }
      setSignedIn(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function paySubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!stationId) return setError(t.errors.pick_station!);
    setBusy(true);
    setError(null);
    try {
      const order = await api.checkout({ stationId, size, items: cart, packageRef: `TOKO-${Date.now().toString().slice(-6)}` });
      onPlaced({ ...order, stationName: stations.find((s) => s.stationId === stationId)?.name ?? '' });
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  const total = cart.reduce((n, i) => n + i.price * i.qty, 0);

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-900">{t.checkout}</h2>
        <button type="button" onClick={onBack} className="text-sm font-semibold text-slate-600">← {t.back}</button>
      </div>

      <div className="rounded-xl bg-white p-4 shadow-sm">
        <ul className="space-y-1 text-sm">
          {cart.map((i) => (
            <li key={i.productId} className="flex justify-between"><span>{i.name} × {i.qty}</span><span>{rupiah(i.price * i.qty)}</span></li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t pt-2 font-semibold"><span>{t.total}</span><span>{rupiah(total)}</span></p>
      </div>

      <div className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <h3 className="font-semibold text-slate-900">{t.shipping}</h3>
        <div className="rounded-lg border-2 border-slate-900 p-3">
          <p className="font-semibold">{t.stationPickup}</p>
          <p className="text-sm text-slate-600">{t.stationHint}</p>
          <p className="text-sm text-slate-600">{t.sizeLine(t.sizes[size]!)}</p>
        </div>
      </div>

      {!signedIn ? (
        <form onSubmit={signInSubmit} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
          <h3 className="font-semibold text-slate-900">{t.account}</h3>
          <p className="text-sm text-slate-600">{t.accountHint}</p>
          <label className="block text-sm font-medium text-slate-700">{t.email}
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
          </label>
          <label className="block text-sm font-medium text-slate-700">{t.password}
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
          </label>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white disabled:opacity-40">
            {t.signIn}
          </button>
        </form>
      ) : (
        <form onSubmit={paySubmit} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
          <fieldset className="space-y-2">
            <legend className="font-medium text-slate-700">{t.pickStation}</legend>
            {ranked.list.map((s) => {
              const score = ranked.byId.get(s.stationId);
              return (
                <label key={s.stationId} className={`flex items-center gap-3 rounded-lg border p-3 ${score ? '' : 'opacity-50'}`}>
                  <input type="radio" name="station" value={s.stationId} disabled={!score}
                         checked={stationId === s.stationId} onChange={() => setStationId(s.stationId)} />
                  <span className="flex-1">
                    <span className="font-medium">{s.name}</span>
                    <span className="block text-xs text-slate-500">
                      {s.isOnline ? t.available(s.availableOfSize, s.totalOfSize) : t.offline}
                      {score && ` · ${t.distance(score.distanceKm)}`}
                    </span>
                  </span>
                  {s.stationId === ranked.topId && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">{t.recommended}</span>
                  )}
                </label>
              );
            })}
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-slate-900 px-4 py-3 font-semibold text-white disabled:opacity-40">
            {t.pay}
          </button>
        </form>
      )}
    </section>
  );
}
