import { copy } from '../copy';
import type { CompartmentRow, DeviceApi, StationInfo } from '../device/types';

type Props = {
  api: DeviceApi;
  station: StationInfo;
  compartments: CompartmentRow[];
  onLogout: () => void;
};

export function SimulatorScreen({ station, onLogout }: Props) {
  return (
    <main className="min-h-screen bg-card p-4">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy/70">{copy.appTitle}</p>
          <h1 className="text-xl font-bold text-navy">{station.name}</h1>
        </div>
        <button onClick={onLogout} className="rounded-full border border-navy px-4 py-1.5 text-sm font-semibold text-navy">
          {copy.controls.logout}
        </button>
      </header>
    </main>
  );
}
