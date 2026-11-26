import { useQuery } from '@tanstack/react-query';
import type { AdminStation } from '@lokta/shared';
import type { ReactNode } from 'react';
import { copy } from '../../copy';
import { adminError, battery, celsius, pct, watt } from '../format';
import type { AdminApi } from '../types';

export const stationOccupancy = (s: AdminStation) => {
  const inService = s.compartments_total - s.maintenance;
  return inService > 0 ? s.occupied / inService : 0;
};

type Props = { api: AdminApi; onOpen?: (stationId: string) => void; actions?: ReactNode };

export function StationsPage({ api, onOpen, actions }: Props) {
  const t = copy.admin.stations;
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => api.stations() });

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy">{copy.admin.nav.stations}</h1>
        {actions}
      </div>
      {stations.error && <p role="alert" className="text-red-600">{adminError(stations.error)}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-navy">
            <tr>
              {[t.name, t.status, t.battery, t.solar, t.temp, t.occupancy, t.anomalies].map((h) => (
                <th key={h} className="px-4 py-2 font-semibold">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(stations.data ?? []).map((s) => (
              <tr key={s.id} aria-label={s.name} className="border-t border-slate-100">
                <td className="px-4 py-2">
                  {onOpen ? (
                    <button className="font-semibold text-navy underline-offset-2 hover:underline" onClick={() => onOpen(s.id)}>
                      {s.name}
                    </button>
                  ) : (
                    <span className="font-semibold">{s.name}</span>
                  )}
                </td>
                <td className="px-4 py-2">
                  <span className={s.is_online ? 'text-emerald-600' : 'text-red-600'}>{s.is_online ? t.online : t.offline}</span>
                </td>
                <td className="px-4 py-2">{battery(s.battery_pct)}</td>
                <td className="px-4 py-2">{watt(s.solar_watt)}</td>
                <td className="px-4 py-2">{celsius(s.avg_temp_c)}</td>
                <td className="px-4 py-2">{pct(stationOccupancy(s))}</td>
                <td className={`px-4 py-2 ${s.open_anomalies ? 'font-semibold text-red-600' : ''}`}>{s.open_anomalies}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
