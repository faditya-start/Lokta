import type { Database } from './database.types';
import type { CompartmentSize, OrderStatus } from './domain';

type Enums = Database['public']['Enums'];
export type AnomalyType = Enums['anomaly_type'];
export type Severity = Enums['severity'];
export type CompartmentStatus = Enums['compartment_status'];
export type DoorState = Enums['door_state'];
export type UserRole = Enums['user_role'];

/** admin_network_summary() */
export type AdminSummary = {
  stations_total: number;
  stations_online: number;
  compartments_total: number;
  compartments_occupied: number;
  /** occupied ÷ compartments not in maintenance, 0..1 */
  occupancy: number;
  active_orders: number;
  open_anomalies: number;
  open_critical: number;
};

/** admin_stations() */
export type AdminStation = {
  id: string;
  name: string;
  type: string;
  address: string | null;
  lat: number;
  lng: number;
  is_online: boolean;
  battery_pct: number | null;
  solar_watt: number | null;
  last_heartbeat_at: string | null;
  avg_temp_c: number | null;
  compartments_total: number;
  occupied: number;
  available: number;
  maintenance: number;
  open_anomalies: number;
};

/** admin_station_compartments() */
export type AdminCompartment = {
  id: string;
  number: number;
  size: CompartmentSize;
  status: CompartmentStatus;
  door_state: DoorState;
  has_parcel: boolean;
  temperature_c: number | null;
  order_id: string | null;
  order_code: string | null;
  order_status: OrderStatus | null;
  ready_at: string | null;
  customer_name: string | null;
};

/** admin_anomalies() */
export type AdminAnomaly = {
  id: string;
  station_id: string;
  station_name: string;
  compartment_number: number | null;
  type: AnomalyType;
  severity: Severity;
  note: string | null;
  created_at: string;
  resolved_at: string | null;
  resolved_by_name: string | null;
};

/** admin_daily_stats(); day is YYYY-MM-DD in Asia/Jakarta */
export type AdminDailyStat = { day: string; orders: number; dropoffs: number; pickups: number };

export type CompartmentTone = 'available' | 'reserved' | 'occupied' | 'overdue' | 'open' | 'maintenance';

/** Grid colour for a compartment: an open door first, then maintenance, then an overdue parcel. */
export function compartmentTone(c: Pick<AdminCompartment, 'status' | 'door_state' | 'order_status'>): CompartmentTone {
  if (c.door_state === 'open') return 'open';
  if (c.status === 'maintenance') return 'maintenance';
  if (c.order_status === 'overdue') return 'overdue';
  return c.status;
}

/** How long a parcel has been in its compartment. */
export function storedFor(readyAt: string | null, now: Date): { hours: number; minutes: number } | null {
  if (!readyAt) return null;
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(readyAt).getTime()) / 60_000));
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

export const ANOMALY_TYPE_LABEL: Record<AnomalyType, { id: string; en: string }> = {
  forced_open: { id: 'Pintu dibuka paksa', en: 'Door forced open' },
  sensor_error: { id: 'Sensor error', en: 'Sensor error' },
  offline: { id: 'Loker offline', en: 'Locker offline' },
  low_battery: { id: 'Baterai lemah', en: 'Low battery' },
  door_left_open: { id: 'Pintu tidak ditutup', en: 'Door left open' },
  overheat: { id: 'Suhu terlalu tinggi', en: 'Overheating' },
  compartment_broken: { id: 'Kompartemen rusak', en: 'Compartment broken' },
  parcel_too_big: { id: 'Paket tidak muat', en: 'Parcel too big' },
};

/** admin_accounts() */
export type AdminAccount = {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string;
  role: UserRole;
  station_id: string | null;
  station_name: string | null;
  active: boolean;
  active_tasks: number;
  delivered: number;
};

/** admin_upsert_station(); id null creates a station */
export type AdminStationInput = { id: string | null; name: string; type: string; address: string | null; lat: number; lng: number };

/** admin_create_account() */
export type AdminAccountInput = {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  role: 'courier' | 'device';
  stationId: string | null;
};

export const STATION_TYPES = ['mrt', 'krl', 'lrt', 'apartment', 'office', 'campus'] as const;

/**
 * Remote unlock warning: only a parcel waiting for its customer is at risk — closing that door
 * empty marks the order picked up. A reserved compartment is still empty (drop-off not done).
 */
export const unlockRisksOrder = (c: Pick<AdminCompartment, 'has_parcel' | 'order_status'>) =>
  c.has_parcel && (c.order_status === 'ready_for_pickup' || c.order_status === 'overdue');
