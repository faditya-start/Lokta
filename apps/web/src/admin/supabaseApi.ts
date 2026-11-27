import type { AdminAccount, AdminAnomaly, AdminCompartment, AdminStation, Database } from '@lokta/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AdminApiError, type AdminApi, type AdminTable } from './types';

function fail(error: { message: string } | null): never {
  const message = error?.message ?? 'unknown';
  if (/fetch|network|Failed to fetch/i.test(message)) throw new AdminApiError('network', message);
  throw new AdminApiError(message, message);
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function createSupabaseAdminApi(client: SupabaseClient<Database>): AdminApi {
  async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
    const { data, error } = await client.rpc(fn as never, args as never);
    if (error) fail(error);
    return data as T;
  }

  return {
    async summary() {
      const s = await rpc<Record<string, number | string>>('admin_network_summary');
      return {
        stations_total: Number(s.stations_total), stations_online: Number(s.stations_online),
        compartments_total: Number(s.compartments_total), compartments_occupied: Number(s.compartments_occupied),
        occupancy: Number(s.occupancy), active_orders: Number(s.active_orders),
        open_anomalies: Number(s.open_anomalies), open_critical: Number(s.open_critical),
      };
    },

    async stations() {
      const rows = await rpc<AdminStation[]>('admin_stations');
      return rows.map((r) => ({ ...r, avg_temp_c: num(r.avg_temp_c) }));
    },

    dailyStats: (days) => rpc('admin_daily_stats', { p_days: days }),

    async stationCompartments(stationId) {
      const rows = await rpc<AdminCompartment[]>('admin_station_compartments', { p_station: stationId });
      return rows.map((r) => ({ ...r, temperature_c: num(r.temperature_c) }));
    },

    async compartmentEvents(compartmentId, limit = 20) {
      const { data, error } = await client
        .from('compartment_events')
        .select('id, type, created_at')
        .eq('compartment_id', compartmentId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) fail(error);
      return data;
    },

    anomalies: ({ openOnly, stationId }) =>
      rpc<AdminAnomaly[]>('admin_anomalies', { p_open_only: openOnly, p_station: stationId ?? null }),

    async unlock(compartmentId, reason) {
      await rpc('admin_unlock', { p_compartment: compartmentId, p_reason: reason });
    },

    async setMaintenance(compartmentId, on, reason) {
      await rpc('admin_set_maintenance', { p_compartment: compartmentId, p_on: on, p_reason: reason });
    },

    async resolveAnomaly(anomalyId, note) {
      await rpc('admin_resolve_anomaly', { p_anomaly: anomalyId, p_note: note ?? null });
    },

    upsertStation: (s) =>
      rpc('admin_upsert_station', { p_id: s.id, p_name: s.name, p_type: s.type, p_address: s.address, p_lat: s.lat, p_lng: s.lng }),

    addCompartments: (stationId, size, count) =>
      rpc('admin_add_compartments', { p_station: stationId, p_size: size, p_count: count }),

    accounts: (role) => rpc<AdminAccount[]>('admin_accounts', { p_role: role }),

    createAccount: (a) =>
      rpc('admin_create_account', {
        p_email: a.email, p_password: a.password, p_full_name: a.fullName, p_phone: a.phone, p_role: a.role, p_station: a.stationId,
      }),

    async setAccountActive(userId, active) {
      await rpc('admin_set_account_active', { p_user: userId, p_active: active });
    },

    async auditLog(limit = 100) {
      const { data, error } = await client
        .from('audit_logs')
        .select('id, action, target, reason, created_at, actor:profiles(full_name)')
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) fail(error);
      return data.map(({ actor, ...row }) => ({
        ...row,
        actor_name: (Array.isArray(actor) ? actor[0]?.full_name : (actor as { full_name: string | null } | null)?.full_name) ?? null,
      }));
    },

    subscribe(onChange) {
      const tables: AdminTable[] = ['stations', 'compartments', 'anomalies', 'orders'];
      // unique topic: a same-topic channel may still be leaving after a remount
      const channel = client.channel(`admin:${Math.random().toString(36).slice(2)}`);
      for (const table of tables) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange(table));
      }
      channel.subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
