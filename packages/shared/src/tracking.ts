import { haversineKm, type LatLng } from './advisor';
import type { CompartmentSize, OrderStatus } from './domain';

/** order_tracking(order) — courier is null unless in transit with a position under 10 minutes old. */
export type OrderTracking = {
  status: OrderStatus;
  station: { id: string; name: string; lat: number; lng: number };
  waypoints: { label: string; lat: number; lng: number; at: string }[];
  courier: { lat: number; lng: number; updated_at: string } | null;
  compartment: { number: number; temperature_c: number | null } | null;
};

export const COURIER_SPEED_KMH = 25;

/** Arrival estimate from a straight line at courier speed; never below one minute. */
export function etaMinutes(from: LatLng, to: LatLng, speedKmh = COURIER_SPEED_KMH): number {
  return Math.max(1, Math.ceil((haversineKm(from, to) / speedKmh) * 60));
}

export type RoutePoint = { kind: 'waypoint' | 'courier' | 'station'; label: string; lat: number; lng: number };

/** The route drawn on the tracking map: journey waypoints, the courier if known, then the station. */
export function routePoints(t: OrderTracking): RoutePoint[] {
  return [
    ...t.waypoints.map((w) => ({ kind: 'waypoint' as const, label: w.label, lat: w.lat, lng: w.lng })),
    ...(t.courier ? [{ kind: 'courier' as const, label: 'courier', lat: t.courier.lat, lng: t.courier.lng }] : []),
    { kind: 'station' as const, label: t.station.name, lat: t.station.lat, lng: t.station.lng },
  ];
}

/** Shop orders: parcel size from the number of items (1 → S, 2–3 → M, 4+ → L). */
export function sizeForItemCount(n: number): CompartmentSize {
  if (n >= 4) return 'L';
  if (n >= 2) return 'M';
  return 'S';
}
