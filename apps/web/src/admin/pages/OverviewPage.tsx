import { useQuery } from '@tanstack/react-query';
import { copy } from '../../copy';
import { adminError, pct } from '../format';
import type { AdminApi } from '../types';

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div role="group" aria-label={label} className="rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="text-3xl font-bold text-navy">{value}</p>
      {hint && <p className="text-sm font-semibold text-red-600">{hint}</p>}
    </div>
  );
}

export function OverviewPage({ api }: { api: AdminApi }) {
  const t = copy.admin;
  const summary = useQuery({ queryKey: ['admin', 'summary'], queryFn: () => api.summary() });
  const daily = useQuery({ queryKey: ['admin', 'daily', 7], queryFn: () => api.dailyStats(7) });
  const max = Math.max(1, ...(daily.data ?? []).map((d) => d.orders));

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-bold text-navy">{t.nav.overview}</h1>
      {summary.error && <p role="alert" className="text-red-600">{adminError(summary.error)}</p>}
      {summary.data && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card label={t.cards.online} value={`${summary.data.stations_online}/${summary.data.stations_total}`} />
          <Card label={t.cards.occupancy} value={pct(summary.data.occupancy)} />
          <Card label={t.cards.activeOrders} value={String(summary.data.active_orders)} />
          <Card
            label={t.cards.openAnomalies}
            value={String(summary.data.open_anomalies)}
            hint={summary.data.open_critical ? t.cards.critical(summary.data.open_critical) : undefined}
          />
        </div>
      )}
      <div className="rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-semibold text-navy">{t.daily}</h2>
        <ul aria-label={t.daily} className="flex h-40 items-end gap-3">
          {(daily.data ?? []).map((d) => (
            <li key={d.day} aria-label={t.dailyBar(d.day, d.orders)} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-xs text-slate-600">{d.orders}</span>
              <span className="w-full rounded-t bg-navy" style={{ height: `${(d.orders / max) * 100}px` }} />
              <span className="text-xs text-slate-500">{d.day.slice(5)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
