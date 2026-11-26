import { useEffect, useMemo, useRef, useState } from 'react';
import { LoginScreen } from './components/LoginScreen';
import { SimulatorScreen } from './components/SimulatorScreen';
import { copy } from './copy';
import { createSupabaseDeviceApi } from './device/supabaseApi';
import { claimStationTab, type ChannelLike } from './device/tabGuard';
import { DeviceApiError, type CompartmentRow, type DeviceApi, type StationInfo } from './device/types';
import { createLoktaClient } from './lib/supabase';

type Props = {
  api?: DeviceApi;
  openChannel?: (name: string) => ChannelLike;
};

type View =
  | { kind: 'signed_out'; error: string | null }
  | { kind: 'loading' }
  | { kind: 'ready'; station: StationInfo; compartments: CompartmentRow[] }
  | { kind: 'other_tab'; station: StationInfo };

function messageFor(error: unknown): string {
  if (error instanceof DeviceApiError) {
    if (error.code === 'invalid_credentials') return copy.login.failed;
    if (error.code === 'not_device') return copy.login.notDevice;
  }
  return copy.login.error;
}

let defaultApi: DeviceApi | null = null;
/** One Supabase client per page: StrictMode renders twice and would otherwise create two auth clients. */
function getDefaultApi(): DeviceApi {
  defaultApi ??= createSupabaseDeviceApi(createLoktaClient());
  return defaultApi;
}

export default function App({ api: injected, openChannel }: Props) {
  const api = useMemo(() => injected ?? getDefaultApi(), [injected]);
  const [view, setView] = useState<View>({ kind: 'signed_out', error: null });
  const releaseTab = useRef<() => void>(() => {});

  useEffect(() => () => releaseTab.current(), []);

  async function signIn(email: string, password: string) {
    setView({ kind: 'loading' });
    try {
      await api.signIn(email, password);
      const { station, compartments } = await api.loadStation();
      const claim = await claimStationTab(station.id, openChannel);
      if (!claim.leader) {
        setView({ kind: 'other_tab', station });
        return;
      }
      releaseTab.current = claim.release;
      setView({ kind: 'ready', station, compartments });
    } catch (error) {
      if (error instanceof DeviceApiError && error.code === 'not_device') await api.signOut().catch(() => {});
      setView({ kind: 'signed_out', error: messageFor(error) });
    }
  }

  async function logout() {
    releaseTab.current();
    releaseTab.current = () => {};
    await api.signOut().catch(() => {});
    setView({ kind: 'signed_out', error: null });
  }

  switch (view.kind) {
    case 'signed_out':
      return <LoginScreen onSubmit={signIn} error={view.error} />;
    case 'loading':
      return <LoginScreen busy />;
    case 'other_tab':
      return (
        <main className="min-h-screen bg-card flex items-center justify-center px-4">
          <div className="max-w-sm rounded-2xl bg-white p-6 text-center shadow-lg space-y-3">
            <h1 className="text-lg font-bold text-navy">{view.station.name}</h1>
            <p role="alert" className="text-slate-700">{copy.otherTab}</p>
            <button onClick={logout} className="rounded-full bg-navy px-5 py-2 font-semibold text-white">
              {copy.controls.logout}
            </button>
          </div>
        </main>
      );
    case 'ready':
      return <SimulatorScreen api={api} station={view.station} compartments={view.compartments} onLogout={logout} />;
  }
}
