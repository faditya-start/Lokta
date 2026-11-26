import { copy } from '../copy';
import type { CompartmentRow, DeviceApi, StationInfo } from '../device/types';
import { useHeartbeat } from '../simulator/useHeartbeat';
import { useLockerDevice } from '../simulator/useLockerDevice';
import { useNonceRotation } from '../simulator/useNonceRotation';
import { EventLog } from './EventLog';
import { KioskPanel } from './KioskPanel';
import { KioskScanner } from './KioskScanner';
import { LockerScene } from './LockerScene';

type Props = {
  api: DeviceApi;
  station: StationInfo;
  compartments: CompartmentRow[];
  onLogout: () => void;
};

export function SimulatorScreen({ api, station, compartments, onLogout }: Props) {
  const rotation = useNonceRotation(api);
  const heartbeat = useHeartbeat(api);
  const { state, dispatch } = useLockerDevice(api, { station, compartments }, { healthy: heartbeat.ok && !rotation.failing });

  async function redeem(token: string) {
    try {
      const result = await api.redeemToken(token);
      // on success the door opens through the realtime unlock command, like any other unlock
      if (!result.ok) dispatch({ type: 'redeem_rejected', code: result.code });
    } catch (error) {
      dispatch({ type: 'log', level: 'error', text: `QR pelanggan: ${error instanceof Error ? error.message : String(error)}` });
    }
  }

  return (
    <main className="min-h-screen bg-card px-4 py-4 md:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy/70">{copy.appTitle}</p>
          <h1 className="text-xl font-bold text-navy">{station.name}</h1>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${state.online ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
          >
            {state.online ? copy.controls.online : copy.controls.offline}
          </span>
          <label className="flex items-center gap-2 text-sm font-medium text-navy">
            <input
              type="checkbox"
              checked={state.autoMode}
              onChange={(e) => dispatch({ type: 'set_auto', on: e.target.checked })}
              className="h-4 w-4 accent-navy"
            />
            {copy.controls.auto}
          </label>
          <button onClick={onLogout} className="rounded-full border border-navy px-4 py-1.5 text-sm font-semibold text-navy">
            {copy.controls.logout}
          </button>
        </div>
      </header>

      <div className="flex flex-col gap-4 md:grid md:grid-cols-3">
        <div className="order-2 md:order-1 md:col-span-2">
          <LockerScene
            compartments={state.compartments}
            order={state.order}
            onParcel={(id, present) => dispatch({ type: 'parcel', compartmentId: id, present })}
            onClose={(id) => dispatch({ type: 'door_closed', compartmentId: id })}
            disabled={!state.online}
          />
        </div>
        <div className="order-1 md:order-2">
          <KioskPanel
            stationId={station.id}
            stationName={station.name}
            nonce={rotation.nonce}
            secondsLeft={rotation.secondsLeft}
            message={state.kiosk}
            now={new Date()}
          />
          <div className="mt-3">
            <KioskScanner onToken={redeem} onInvalid={() => dispatch({ type: 'redeem_rejected', code: 'invalid_token' })} />
          </div>
        </div>
        <div className="order-3 md:col-span-3">
          <EventLog entries={state.log} />
        </div>
      </div>
    </main>
  );
}
