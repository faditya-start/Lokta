import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { copy } from '../copy';
import { AnomaliesPage } from './pages/AnomaliesPage';
import { OverviewPage } from './pages/OverviewPage';
import { StationDetailPage } from './pages/StationDetailPage';
import { StationsPage } from './pages/StationsPage';
import type { AdminApi } from './types';
import { useAdminRealtime } from './useAdminRealtime';

type Props = { api: AdminApi; onLogout: () => void };

export type AdminView =
  | { page: 'overview' }
  | { page: 'stations' }
  | { page: 'station'; stationId: string }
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
  const current = view.page === 'station' ? 'stations' : view.page;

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
        {view.page === 'stations' && <StationsPage api={api} onOpen={(stationId) => setView({ page: 'station', stationId })} />}
        {view.page === 'station' && (
          <StationDetailPage api={api} stationId={view.stationId} onBack={() => setView({ page: 'stations' })} />
        )}
        {view.page === 'anomalies' && <AnomaliesPage api={api} />}
      </main>
    </div>
  );
}
