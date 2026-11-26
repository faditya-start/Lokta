import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { copy } from '../copy';
import { AccountsPage } from './pages/AccountsPage';
import { AnomaliesPage } from './pages/AnomaliesPage';
import { AuditPage } from './pages/AuditPage';
import { OverviewPage } from './pages/OverviewPage';
import { StationDetailPage } from './pages/StationDetailPage';
import { StationFormPage } from './pages/StationFormPage';
import { StationsPage } from './pages/StationsPage';
import type { AdminApi } from './types';
import { useAdminRealtime } from './useAdminRealtime';

type Props = { api: AdminApi; onLogout: () => void };

export type AdminView =
  | { page: 'overview' }
  | { page: 'stations' }
  | { page: 'station'; stationId: string }
  | { page: 'stationForm'; stationId: string | null }
  | { page: 'anomalies' }
  | { page: 'accounts' }
  | { page: 'audit' };

const NAV = ['overview', 'stations', 'anomalies', 'accounts', 'audit'] as const;

/** The admin dashboard (PRD §8.3). Owns its query cache so the simulator path stays untouched. */
export function AdminApp({ api, onLogout }: Props) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: import.meta.env.MODE === 'test' ? false : 1, staleTime: 10_000 } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <Shell api={api} onLogout={onLogout} />
    </QueryClientProvider>
  );
}

function Shell({ api, onLogout }: Props) {
  useAdminRealtime(api);
  const [view, setView] = useState<AdminView>({ page: 'overview' });
  const current = view.page === 'station' || view.page === 'stationForm' ? 'stations' : view.page;

  return (
    <div className="min-h-screen bg-card md:flex">
      <nav className="flex gap-1 overflow-x-auto bg-navy p-3 text-white md:w-56 md:flex-col md:p-4">
        <p className="mb-4 hidden text-lg font-bold md:block">{copy.admin.title}</p>
        {NAV.map((page) => (
          <button
            key={page}
            aria-current={current === page ? 'page' : undefined}
            onClick={() => setView({ page } as AdminView)}
            className={`rounded-lg px-3 py-2 text-left font-medium ${current === page ? 'bg-white text-navy' : 'hover:bg-white/10'}`}
          >
            {copy.admin.nav[page]}
          </button>
        ))}
        <button onClick={onLogout} className="rounded-lg px-3 py-2 text-left font-medium hover:bg-white/10 md:mt-auto">
          {copy.admin.logout}
        </button>
      </nav>
      <main className="flex-1 p-4 md:p-8">
        {view.page === 'overview' && <OverviewPage api={api} />}
        {view.page === 'stations' && (
          <StationsPage
            api={api}
            onOpen={(stationId) => setView({ page: 'station', stationId })}
            actions={
              <button onClick={() => setView({ page: 'stationForm', stationId: null })}
                      className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
                {copy.admin.stationForm.add}
              </button>
            }
          />
        )}
        {view.page === 'station' && (
          <StationDetailPage
            api={api}
            stationId={view.stationId}
            onBack={() => setView({ page: 'stations' })}
            onEdit={() => setView({ page: 'stationForm', stationId: view.stationId })}
          />
        )}
        {view.page === 'stationForm' && (
          <StationFormRoute
            api={api}
            stationId={view.stationId}
            onDone={(id) => setView(view.stationId ? { page: 'station', stationId: id } : { page: 'stations' })}
            onCancel={() => setView(view.stationId ? { page: 'station', stationId: view.stationId } : { page: 'stations' })}
          />
        )}
        {view.page === 'anomalies' && <AnomaliesPage api={api} />}
        {view.page === 'accounts' && <AccountsPage api={api} />}
        {view.page === 'audit' && <AuditPage api={api} />}
      </main>
    </div>
  );
}

type FormRouteProps = { api: AdminApi; stationId: string | null; onDone: (id: string) => void; onCancel: () => void };

/** Waits for the station being edited before showing its form. */
function StationFormRoute({ api, stationId, onDone, onCancel }: FormRouteProps) {
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => api.stations(), enabled: stationId !== null });
  if (stationId && !stations.data) return <p className="text-slate-500">{copy.admin.loading}</p>;
  const station = stationId ? (stations.data?.find((s) => s.id === stationId) ?? null) : null;
  return <StationFormPage api={api} station={station} onDone={onDone} onCancel={onCancel} />;
}
