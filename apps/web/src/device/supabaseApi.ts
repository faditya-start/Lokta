import { isAccessErrorCode } from '@lokta/shared';
import type { LoktaClient } from '../lib/supabase';
import {
  DeviceApiError,
  type ChannelStatus,
  type CompartmentRow,
  type DeviceApi,
  type NonceInfo,
  type RedeemResult,
  type UnlockCommand,
} from './types';

const COMPARTMENT_COLUMNS = 'id, number, size, status, door_state, has_parcel, temperature_c';
const COMMAND_COLUMNS = 'id, compartment_id, purpose, status, created_at';

/** Delay before re-creating a channel the server closed or whose change capture failed. */
export const RECONNECT_MS = 5000;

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
      // only this tab's session — never revoke the device's other sessions
      await client.auth.signOut({ scope: 'local' });
    },

    async currentRole() {
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) return null;
      const profile = await client.from('profiles').select('role').eq('id', auth.user.id).single();
      if (profile.error) fail(profile.error);
      return profile.data.role;
    },

    onSignedOut(callback) {
      const { data } = client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') callback();
      });
      return () => data.subscription.unsubscribe();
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

    async redeemToken(token): Promise<RedeemResult> {
      const { data, error } = await client.rpc('device_redeem_token', { p_token: token });
      if (error) {
        if (isAccessErrorCode(error.message)) return { ok: false, code: error.message };
        fail(error);
      }
      const d = data as { order_id: string; compartment_number: number };
      return { ok: true, orderId: d.order_id, compartmentNumber: d.compartment_number };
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
      let active = true;
      let current: ReturnType<LoktaClient['channel']> | null = null;
      let retry: ReturnType<typeof setTimeout> | undefined;

      const drop = () => {
        const old = current;
        current = null;
        if (old) void client.removeChannel(old);
      };

      // Phoenix only rejoins by itself after errors/timeouts; a server-side close or a failed
      // change-capture setup needs a fresh channel.
      const restart = () => {
        drop();
        clearTimeout(retry);
        retry = setTimeout(() => {
          if (active) connect();
        }, RECONNECT_MS);
      };

      const connect = () => {
        // The channel reports SUBSCRIBED before Postgres change capture is live (the replication
        // slot is created lazily), so only report SUBSCRIBED once the postgres_changes system
        // message confirms it — otherwise inserts in that gap are silently missed.
        let joined = false;
        let cdcReady = false;
        // A unique topic per connection: client.channel() returns an existing channel with the
        // same topic, which may still be leaving after a previous unsubscribe (StrictMode, re-login).
        const channel = client.channel(`station:${stationId}:${crypto.randomUUID()}`);
        const mine = () => active && current === channel;
        const maybeReady = () => {
          if (joined && cdcReady) handlers.onStatus('SUBSCRIBED');
        };

        channel
          .on('system', {}, (payload: { extension?: string; status?: string }) => {
            if (!mine() || payload.extension !== 'postgres_changes') return;
            if (payload.status === 'ok') {
              cdcReady = true;
              maybeReady();
            } else {
              handlers.onStatus('CHANNEL_ERROR');
              restart();
            }
          })
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'unlock_commands', filter: `station_id=eq.${stationId}` },
            (payload) => {
              if (mine()) handlers.onCommand(payload.new as UnlockCommand);
            },
          )
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'compartments', filter: `station_id=eq.${stationId}` },
            (payload) => {
              if (!mine()) return;
              const row = payload.new as CompartmentRow;
              handlers.onCompartment({ ...row, temperature_c: row.temperature_c === null ? null : Number(row.temperature_c) });
            },
          );

        current = channel;
        channel.subscribe((status) => {
          if (!mine()) return;
          if (status === 'SUBSCRIBED') {
            joined = true;
            maybeReady();
            return;
          }
          joined = false;
          cdcReady = false;
          handlers.onStatus(status as ChannelStatus);
          if (status === 'CLOSED') restart();
        });
      };

      connect();
      return () => {
        active = false;
        clearTimeout(retry);
        drop();
      };
    },
  };
}
