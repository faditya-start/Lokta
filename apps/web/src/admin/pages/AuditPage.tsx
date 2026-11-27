import { useQuery } from '@tanstack/react-query';
import { copy } from '../../copy';
import { adminError, dateTime } from '../format';
import type { AdminApi } from '../types';

export function AuditPage({ api }: { api: AdminApi }) {
  const t = copy.admin.audit;
  const audit = useQuery({ queryKey: ['admin', 'audit'], queryFn: () => api.auditLog(100) });
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold text-navy">{copy.admin.nav.audit}</h1>
      {audit.error && <p role="alert" className="text-red-600">{adminError(audit.error)}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-navy">
            <tr>{[t.time, t.admin, t.action, t.target, t.reason].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {(audit.data ?? []).map((e) => {
              const action = t.actions[e.action] ?? e.action;
              return (
                <tr key={e.id} aria-label={action} className="border-t border-slate-100">
                  <td className="px-4 py-2 whitespace-nowrap">{dateTime(e.created_at)}</td>
                  <td className="px-4 py-2">{e.actor_name ?? '—'}</td>
                  <td className="px-4 py-2 font-semibold">{action}</td>
                  <td className="px-4 py-2 font-mono text-xs">{e.target ?? '—'}</td>
                  <td className="px-4 py-2">{e.reason ?? '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {audit.isSuccess && audit.data.length === 0 && <p className="p-4 text-slate-500">{t.empty}</p>}
      </div>
    </section>
  );
}
