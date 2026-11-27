import type { Database } from '@lokta/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ShopApiError, type ShopApi } from './types';

function fail(error: { message: string } | null): never {
  const message = error?.message ?? 'unknown';
  if (/fetch|network|Failed to fetch/i.test(message)) throw new ShopApiError('network', message);
  throw new ShopApiError(message, message);
}

export function createSupabaseShopApi(client: SupabaseClient<Database>): ShopApi {
  return {
    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        if (/invalid login credentials/i.test(error.message)) throw new ShopApiError('invalid_credentials', error.message);
        fail(error);
      }
    },

    async signOut() {
      await client.auth.signOut();
    },

    async currentRole() {
      const { data: auth } = await client.auth.getUser();
      if (!auth.user) return null;
      const profile = await client.from('profiles').select('role').eq('id', auth.user.id).single();
      if (profile.error) fail(profile.error);
      return profile.data.role;
    },

    async stations(size) {
      const { data, error } = await client.rpc('station_availability', { p_size: size });
      if (error) fail(error);
      return data.map((r) => ({
        stationId: r.station_id,
        name: r.name,
        lat: r.lat,
        lng: r.lng,
        isOnline: r.is_online,
        availableOfSize: r.available_of_size,
        totalOfSize: r.total_of_size,
        predictedOccupancy: Number(r.predicted_occupancy),
        anomalies30d: r.anomalies_30d,
      }));
    },

    async checkout({ stationId, size, items, packageRef }) {
      const { data, error } = await client.rpc('ecommerce_checkout', {
        p_station: stationId,
        p_size: size,
        p_shop_name: 'Toko Contoh LOKTA',
        p_items: items.map((i) => ({ name: i.name, price: i.price, qty: i.qty })),
        p_package_ref: packageRef,
      });
      if (error) fail(error);
      return { orderId: data.id, code: data.code };
    },

    async advance(orderId) {
      const { data, error } = await client.rpc('ecommerce_advance', { p_order: orderId });
      if (error) fail(error);
      return { label: data.location ?? '', status: data.status };
    },

    async journey(orderId) {
      const { data, error } = await client
        .from('order_events')
        .select('location, created_at')
        .eq('order_id', orderId)
        .not('lat', 'is', null)
        .order('created_at');
      if (error) fail(error);
      return data.map((e) => ({ label: e.location ?? '', at: e.created_at }));
    },
  };
}
