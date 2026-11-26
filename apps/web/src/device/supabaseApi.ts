import type { LoktaClient } from '../lib/supabase';
import {
  DeviceApiError,
  type ChannelStatus,
  type CompartmentRow,
  type DeviceApi,
  type NonceInfo,
  type UnlockCommand,
} from './types';

const COMPARTMENT_COLUMNS = 'id, number, size, status, door_state, has_parcel, temperature_c';
const COMMAND_COLUMNS = 'id, compartment_id, purpose, status, created_at';

function fail(error: { message: string } | null): never {
  const message = error?.message ?? 'unknown';
  if (/fetch|network|Failed to fetch/i.test(message)) throw new DeviceApiError('network', message);
  throw new DeviceApiError(message, message);
}

export function createSupabaseDeviceApi(client: LoktaClient): DeviceApi {
  return {
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) return;
      if (error.status === 400 || /invalid login/i.test(error.message)) {
        throw new DeviceApiError('invalid_credentials', error.message);
      }
      fail(error);
    },

    async signOut() {
      await client.auth.signOut();
    },

    async loadStation() {
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) throw new DeviceApiError('not_device', 'not signed in');

      const profile = await client.from('profiles').select('role, station_id').eq('id', auth.user.id).single();
      if (profile.error) fail(profile.error);
      if (profile.data.role !== 'device' || !profile.data.station_id) {
        throw new DeviceApiError('not_device');
      }
      const stationId = profile.data.station_id;

      const [station, compartments] = await Promise.all([
        client.from('stations').select('id, name').eq('id', stationId).single(),
        client.from('compartments').select(COMPARTMENT_COLUMNS).eq('station_id', stationId).order('number'),
      ]);
      if (station.error) fail(station.error);
      if (compartments.error) fail(compartments.error);

      return {
        station: station.data,
        compartments: compartments.data.map((r) => ({ ...r, temperature_c: r.temperature_c === null ? null : Number(r.temperature_c) })),
      };
    },

    async rotateNonce(): Promise<NonceInfo> {
      const { data, error } = await client.rpc('device_rotate_nonce');
      if (error) fail(error);
      const d = data as { nonce: string; short_code: string; expires_at: string };
      return { nonce: d.nonce, shortCode: d.short_code, expiresAt: d.expires_at };
    },

    async heartbeat(batteryPct, solarWatt) {
      const { error } = await client.rpc('device_heartbeat', { p_battery: batteryPct, p_solar_watt: solarWatt });
      if (error) fail(error);
    },

    async report(compartmentId, event) {
      const { error } = await client.rpc('device_report', { p_compartment: compartmentId, p_type: event });
      if (error) fail(error);
    },

    async recentPendingCommands(stationId, windowMs) {
      const since = new Date(Date.now() - windowMs).toISOString();
      const { data, error } = await client
        .from('unlock_commands')
        .select(COMMAND_COLUMNS)
        .eq('station_id', stationId)
        .eq('status', 'pending')
        .gte('created_at', since)
        .order('created_at');
      if (error) fail(error);
      return data as UnlockCommand[];
    },

    subscribe(stationId, handlers) {
      // The channel reports SUBSCRIBED before Postgres change capture is live (the replication
      // slot is created lazily), so only report SUBSCRIBED once the postgres_changes system
      // message confirms it — otherwise inserts in that gap are silently missed.
      let joined = false;
      let cdcReady = false;
      const maybeReady = () => {
        if (joined && cdcReady) handlers.onStatus('SUBSCRIBED');
      };

      const channel = client
        .channel(`station:${stationId}`)
        .on('system', {}, (payload: { extension?: string; status?: string; message?: string }) => {
          if (payload.extension !== 'postgres_changes') return;
          if (payload.status === 'ok') {
            cdcReady = true;
            maybeReady();
          } else {
            handlers.onStatus('CHANNEL_ERROR');
          }
        })
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'unlock_commands', filter: `station_id=eq.${stationId}` },
          (payload) => handlers.onCommand(payload.new as UnlockCommand),
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'compartments', filter: `station_id=eq.${stationId}` },
          (payload) => {
            const row = payload.new as CompartmentRow;
            handlers.onCompartment({ ...row, temperature_c: row.temperature_c === null ? null : Number(row.temperature_c) });
          },
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            joined = true;
            maybeReady();
            return;
          }
          joined = false;
          cdcReady = false;
          handlers.onStatus(status as ChannelStatus);
        });

      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
