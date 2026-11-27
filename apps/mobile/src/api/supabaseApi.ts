import type { AdminAnomaly, AdminCompartment, AdminStation, AdminSummary, CompartmentSize, OrderTracking } from '@lokta/shared';
import type { LoktaClient } from '../lib/supabase';
import {
  LoktaApiError,
  type AccessState,
  type AccessToken,
  type AppNotification,
  type LoktaApi,
  type OrderDetail,
  type OrderEvent,
  type CourierTask,
  type OrderSummary,
  type ProblemResult,
  type Profile,
  type Quote,
  type StationOption,
  type UnlockResult,
  type VerifyPinResult,
} from './types';

const ORDER_COLUMNS =
  'id, code, status, size, shop_name, package_ref, total, reserved_until, ready_at, created_at, station:stations(id, name), compartment:compartments(number)';
const COURIER_COLUMNS =
  'id, code, status, size, shop_name, package_ref, total, reserved_until, ready_at, created_at, courier_id, station:stations(id, name, lat, lng), compartment:compartments(number)';
const ORDER_DETAIL_COLUMNS = `${ORDER_COLUMNS}, items, base_price, service_fee, discount, access_version, paid_at, picked_up_at`;
const PROFILE_COLUMNS = 'id, full_name, phone, address, avatar_url, language, role';
const NOTIFICATION_COLUMNS = 'id, type, title, body, data, read_at, created_at';

function fail(error: { message: string; code?: string; status?: number } | null): never {
  const message = error?.message ?? 'unknown';
  if (/fetch|network|Failed to fetch|Network request failed/i.test(message)) throw new LoktaApiError('network', message);
  // business errors are raised as P0001 with the code as the message
  throw new LoktaApiError(message, message);
}

export function createSupabaseLoktaApi(client: LoktaClient): LoktaApi {
  const uid = async () => {
    const { data } = await client.auth.getSession();
    const id = data.session?.user.id;
    if (!id) throw new LoktaApiError('forbidden', 'not signed in');
    return id;
  };

  const rpc = async <T>(fn: string, args?: Record<string, unknown>): Promise<T> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data, error } = await (client.rpc as any)(fn, args);
    if (error) fail(error);
    return data as T;
  };

  return {
    // ---------- auth ----------
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (!error) return;
      if (error.status === 400 && /invalid login/i.test(error.message)) throw new LoktaApiError('invalid_credentials', error.message);
      fail(error);
    },

    async signUp({ fullName, email, phone, password }) {
      const { error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } });
      if (!error) return;
      if (/already registered|already exists/i.test(error.message)) throw new LoktaApiError('email_taken', error.message);
      fail(error);
    },

    async signOut() {
      await client.auth.signOut({ scope: 'local' });
    },

    async currentUserId() {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    },

    onAuthChange(callback) {
      const { data } = client.auth.onAuthStateChange((_event, session) => callback(session?.user.id ?? null));
      return () => data.subscription.unsubscribe();
    },

    // ---------- profile & wallet ----------
    async getProfile() {
      const { data, error } = await client.from('profiles').select(PROFILE_COLUMNS).eq('id', await uid()).single();
      if (error) fail(error);
      return data as Profile;
    },

    async updateProfile(patch) {
      const { error } = await client.from('profiles').update(patch).eq('id', await uid());
      if (error) fail(error);
    },

    async getBalance() {
      const { data, error } = await client.from('wallets').select('balance').eq('user_id', await uid()).single();
      if (error) fail(error);
      return data.balance;
    },

    topUp: (amount) => rpc<number>('topup_wallet', { p_amount: amount }),
    verifyPin: (pin) => rpc<VerifyPinResult>('verify_pin', { p_pin: pin }),
    async setPin(pin, ticket) {
      await rpc('set_pin', { p_pin: pin, p_pin_ticket: ticket ?? null });
    },

    // ---------- stations & orders ----------
    async stationOptions(size: CompartmentSize): Promise<StationOption[]> {
      const rows = await rpc<
        { station_id: string; name: string; type: string; lat: number; lng: number; is_online: boolean; available_of_size: number; total_of_size: number; available_total: number; predicted_occupancy: number | string; anomalies_30d: number }[]
      >('station_availability', { p_size: size });
      return rows.map((r) => ({
        stationId: r.station_id,
        name: r.name,
        type: r.type,
        lat: r.lat,
        lng: r.lng,
        isOnline: r.is_online,
        availableOfSize: r.available_of_size,
        totalOfSize: r.total_of_size,
        availableTotal: r.available_total,
        predictedOccupancy: Number(r.predicted_occupancy),
        anomalies30d: r.anomalies_30d,
      }));
    },

    quote: (size, promo) => rpc<Quote>('quote_price', { p_size: size, p_promo: promo ?? null }),

    async createOrder({ stationId, size, packageRef, pickupWindow, promo }) {
      const created = await rpc<{ id: string }>('create_order', {
        p_station: stationId,
        p_size: size,
        p_package_ref: packageRef,
        p_pickup_window: pickupWindow ? `[${pickupWindow[0]},${pickupWindow[1]})` : null,
        p_promo: promo ?? null,
      });
      const { data, error } = await client.from('orders').select(ORDER_COLUMNS).eq('id', created.id).single();
      if (error) fail(error);
      return data as unknown as OrderSummary;
    },

    async payOrder(orderId, method, ticket) {
      await rpc('pay_order', { p_order: orderId, p_method: method, p_pin_ticket: ticket ?? null });
    },

    async cancelOrder(orderId) {
      await rpc('cancel_order', { p_order: orderId });
    },

    async listOrders() {
      const { data, error } = await client
        .from('orders')
        .select(ORDER_COLUMNS)
        .eq('customer_id', await uid())
        .order('created_at', { ascending: false });
      if (error) fail(error);
      return data as unknown as OrderSummary[];
    },

    async getOrder(id) {
      const { data, error } = await client.from('orders').select(ORDER_DETAIL_COLUMNS).eq('id', id).single();
      if (error) fail(error);
      return data as unknown as OrderDetail;
    },

    async orderEvents(id) {
      const { data, error } = await client
        .from('order_events')
        .select('id, status, description, location, created_at')
        .eq('order_id', id)
        .order('created_at');
      if (error) fail(error);
      return data as OrderEvent[];
    },

    // ---------- access ----------
    accessState: (orderId) => rpc<AccessState>('order_access_state', { p_order: orderId }),
    issueAccessToken: (orderId) => rpc<AccessToken>('issue_access_token', { p_order: orderId }),
    payOverdue: (orderId, method, ticket) =>
      rpc('pay_overdue', { p_order: orderId, p_method: method, p_pin_ticket: ticket ?? null }),
    requestUnlock: (stationId, code, orderId, ticket) =>
      rpc<UnlockResult>('request_unlock', { p_station: stationId, p_code: code, p_order: orderId ?? null, p_ticket: ticket ?? null }),

    // ---------- notifications ----------
    async listNotifications() {
      const { data, error } = await client
        .from('notifications')
        .select(NOTIFICATION_COLUMNS)
        .eq('user_id', await uid())
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) fail(error);
      return data as AppNotification[];
    },

    async markNotificationRead(id) {
      const { error } = await client.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
      if (error) fail(error);
    },

    async courierTasks() {
      const { data, error } = await client
        .from('orders')
        .select(`${COURIER_COLUMNS}`)
        .in('status', ['awaiting_dropoff', 'in_transit'])
        .order('created_at');
      if (error) fail(error);
      return data as unknown as CourierTask[];
    },

    async courierHistory() {
      const { data, error } = await client
        .from('orders')
        .select(ORDER_COLUMNS)
        .eq('courier_id', await uid())
        .in('status', ['ready_for_pickup', 'overdue', 'picked_up', 'completed'])
        .order('ready_at', { ascending: false })
        .limit(50);
      if (error) fail(error);
      return data as unknown as OrderSummary[];
    },

    async courierPickup(orderId) {
      await rpc('courier_pickup', { p_order: orderId });
    },

    reportProblem: (orderId, kind, note) =>
      rpc<ProblemResult>('courier_report_problem', { p_order: orderId, p_kind: kind, p_note: note ?? null }),

    orderTracking: (orderId) => rpc<OrderTracking>('order_tracking', { p_order: orderId }),

    async courierUpdateLocation(lat, lng, accuracy) {
      await rpc('courier_update_location', { p_lat: lat, p_lng: lng, p_accuracy: accuracy ?? null });
    },

    async adminSummary() {
      const s = await rpc<Record<string, number | string>>('admin_network_summary', {});
      return Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Number(v)])) as unknown as AdminSummary;
    },
    async adminStations() {
      const rows = await rpc<AdminStation[]>('admin_stations', {});
      return rows.map((r) => ({ ...r, avg_temp_c: r.avg_temp_c === null ? null : Number(r.avg_temp_c) }));
    },
    async adminStationCompartments(stationId) {
      const rows = await rpc<AdminCompartment[]>('admin_station_compartments', { p_station: stationId });
      return rows.map((r) => ({ ...r, temperature_c: r.temperature_c === null ? null : Number(r.temperature_c) }));
    },
    adminAnomalies: (openOnly) => rpc<AdminAnomaly[]>('admin_anomalies', { p_open_only: openOnly, p_station: null }),
    async adminUnlock(compartmentId, reason) {
      await rpc('admin_unlock', { p_compartment: compartmentId, p_reason: reason });
    },
    async adminSetMaintenance(compartmentId, on, reason) {
      await rpc('admin_set_maintenance', { p_compartment: compartmentId, p_on: on, p_reason: reason });
    },
    async adminResolveAnomaly(anomalyId, note) {
      await rpc('admin_resolve_anomaly', { p_anomaly: anomalyId, p_note: note ?? null });
    },

    subscribeAdmin(onChange) {
      let active = true;
      const channel = client.channel(`admin:${Math.random().toString(36).slice(2)}`);
      for (const table of ['anomalies', 'compartments', 'stations', 'orders'] as const) {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
          if (active) onChange(table);
        });
      }
      channel.subscribe();
      return () => {
        active = false;
        void client.removeChannel(channel);
      };
    },

    subscribeUser(userId, handlers) {
      let active = true;
      // unique topic per connection: client.channel() reuses a same-topic channel that may still be leaving
      const channel = client
        .channel(`user:${userId}:${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `customer_id=eq.${userId}` }, (payload) => {
          const row = (payload.new ?? payload.old) as { id?: string };
          if (active && row?.id) handlers.onOrderChange(row.id);
        })
        // couriers: their parcels changing (a drop-off door closing makes the order ready)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `courier_id=eq.${userId}` }, (payload) => {
          const row = (payload.new ?? payload.old) as { id?: string };
          if (active && row?.id) handlers.onOrderChange(row.id);
        })
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (payload) => {
          if (active) handlers.onNotification(payload.new as AppNotification);
        })
        .subscribe();
      return () => {
        active = false;
        void client.removeChannel(channel);
      };
    },
  };
}
