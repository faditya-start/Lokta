import { ANOMALY_TYPE_LABEL, type AdminAnomaly } from '@lokta/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { copy } from '../../copy';
import { ReasonDialog } from '../components/ReasonDialog';
import { adminError, dateTime } from '../format';
import type { AdminApi } from '../types';

export function AnomaliesPage({ api }: { api: AdminApi }) {
  const t = copy.admin.anomalies;
  const queryClient = useQueryClient();
  const [openOnly, setOpenOnly] = useState(true);
  const [resolving, setResolving] = useState<AdminAnomaly | null>(null);
  const filter = { openOnly };
  const anomalies = useQuery({ queryKey: ['admin', 'anomalies', filter], queryFn: () => api.anomalies(filter) });
  const severity = { high: t.critical, medium: t.medium, low: t.low };

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">{copy.admin.nav.anomalies}</h1>
      <div className="flex gap-2">
        {[true, false].map((v) => (
          <button key={String(v)} aria-pressed={openOnly === v} onClick={() => setOpenOnly(v)}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${openOnly === v ? 'bg-navy text-white' : 'bg-white text-navy'}`}>
            {v ? t.open : t.all}
          </button>
        ))}
      </div>
      {anomalies.error && <p role="alert" className="text-red-600">{adminError(anomalies.error)}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-navy">
            <tr>{[t.time, t.station, t.locker, t.type, t.severity, t.note, t.status, ''].map((h, i) => <th key={i} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {(anomalies.data ?? []).map((a) => (
              <tr key={a.id} aria-label={`${a.station_name} ${ANOMALY_TYPE_LABEL[a.type].id}`} className="border-t border-slate-100">
                <td className="px-4 py-2 whitespace-nowrap">{dateTime(a.created_at)}</td>
                <td className="px-4 py-2">{a.station_name}</td>
                <td className="px-4 py-2">{a.compartment_number === null ? '—' : `#${a.compartment_number}`}</td>
                <td className="px-4 py-2">{ANOMALY_TYPE_LABEL[a.type].id}</td>
                <td className="px-4 py-2">
                  <span className={a.severity === 'high' ? 'rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700' : ''}>
                    {severity[a.severity]}
                  </span>
                </td>
                <td className="px-4 py-2">{a.note ?? '—'}</td>
                <td className="px-4 py-2">{a.resolved_at ? t.resolved : t.unresolved}</td>
                <td className="px-4 py-2">
                  {!a.resolved_at && (
                    <button onClick={() => setResolving(a)} className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">
                      {t.resolve}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {anomalies.isSuccess && anomalies.data.length === 0 && <p className="p-4 text-slate-500">{t.empty}</p>}
      </div>

      {resolving && (
        <ReasonDialog
          title={t.resolveTitle}
          label={copy.admin.dialog.note}
          confirmLabel={t.resolve}
          optional
          onCancel={() => setResolving(null)}
          onConfirm={async (note) => {
            await api.resolveAnomaly(resolving.id, note || undefined);
            setResolving(null);
            await Promise.all(['anomalies', 'stations', 'summary'].map((k) => queryClient.invalidateQueries({ queryKey: ['admin', k] })));
          }}
        />
      )}
    </section>
  );
}
