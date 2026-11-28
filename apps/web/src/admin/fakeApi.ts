import type {
  AdminAccount,
  AdminAccountInput,
  AdminAnomaly,
  AdminCompartment,
  AdminDailyStat,
  AdminStation,
  AdminStationInput,
  AdminSummary,
  CompartmentSize,
} from '@lokta/shared';
import { AdminApiError, type AdminApi, type AdminTable, type AuditEntry, type CompartmentEvent } from './types';

type Method = keyof AdminApi;
type StationState = Omit<AdminStation, 'avg_temp_c' | 'compartments_total' | 'occupied' | 'available' | 'maintenance' | 'open_anomalies'>;
type CompartmentState = AdminCompartment & { station_id: string };

const ACTIVE = ['awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue'];
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

function comp(station_id: string, number: number, temp: number, extra: Partial<AdminCompartment> = {}): CompartmentState {
  return {
    station_id, id: `${station_id}-c${number}`, number, size: number <= 3 ? 'S' : number <= 5 ? 'M' : 'L',
    status: 'available', door_state: 'locked', has_parcel: false, temperature_c: temp,
    order_id: null, order_code: null, order_status: null, ready_at: null, customer_name: null, ...extra,
  };
}

/** In-memory AdminApi mirroring the server's rules. Fixed fixture used by the admin tests. */
export class FakeAdminApi implements AdminApi {
  stationRows: StationState[] = [
    { id: 'st-a', name: 'MRT Fatmawati', type: 'mrt', address: 'Jl. RS Fatmawati Raya', lat: -6.29245, lng: 106.79295,
      is_online: true, battery_pct: 92, solar_watt: 180, last_heartbeat_at: ago(0) },
    { id: 'st-b', name: 'MRT Cipete Raya', type: 'mrt', address: null, lat: -6.27836, lng: 106.7977,
      is_online: false, battery_pct: 88, solar_watt: 0, last_heartbeat_at: ago(30) },
  ];
  compartments: CompartmentState[] = [
    comp('st-a', 1, 28, { status: 'occupied', has_parcel: true, order_id: 'o-103', order_code: 'LKT000103',
                          order_status: 'ready_for_pickup', ready_at: ago(145), customer_name: 'Daffa Aditya' }),
    comp('st-a', 2, 29, { status: 'occupied', has_parcel: true, order_id: 'o-107', order_code: 'LKT000107',
                          order_status: 'overdue', ready_at: ago(30 * 60), customer_name: 'Kofipah' }),
    comp('st-a', 3, 29, { status: 'occupied', door_state: 'open', has_parcel: true, order_id: 'o-108', order_code: 'LKT000108',
                          order_status: 'ready_for_pickup', ready_at: ago(60), customer_name: 'Sari' }),
    comp('st-a', 4, 29, { status: 'reserved', order_id: 'o-101', order_code: 'LKT000101', order_status: 'in_transit' }),
    comp('st-a', 5, 30),
    comp('st-a', 6, 29),
    ...[1, 2, 3, 4, 5, 6].map((n) => comp('st-b', n, 28)),
  ];
  anomalyRows: AdminAnomaly[] = [
    { id: 'an-1', station_id: 'st-a', station_name: 'MRT Fatmawati', compartment_number: null, type: 'offline', severity: 'high',
      note: 'No heartbeat for more than 45 seconds', created_at: ago(10), resolved_at: null, resolved_by_name: null },
    { id: 'an-2', station_id: 'st-a', station_name: 'MRT Fatmawati', compartment_number: 4, type: 'parcel_too_big', severity: 'low',
      note: 'Reported by courier', created_at: ago(5), resolved_at: null, resolved_by_name: null },
  ];
  accountRows: AdminAccount[] = [
    { id: 'u-kurir', full_name: 'Budi Kurir', phone: '081200000002', email: 'courier@lokta.test', role: 'courier',
      station_id: null, station_name: null, active: true, active_tasks: 1, delivered: 3 },
    { id: 'u-dev-a', full_name: 'Loker MRT Fatmawati', phone: null, email: 'device-1@lokta.test', role: 'device',
      station_id: 'st-a', station_name: 'MRT Fatmawati', active: true, active_tasks: 0, delivered: 0 },
  ];
  audit: AuditEntry[] = [
    { id: 1, actor_name: 'Admin LOKTA', action: 'admin_unlock', target: 'st-a-c1', reason: 'Uji coba', created_at: ago(60) },
  ];
  calls: { method: Method; args: unknown[] }[] = [];

  private failures = new Map<Method, string[]>();
  private listeners = new Set<(table: AdminTable) => void>();
  private seq = 100;

  failNext(method: Method, code: string) {
    this.failures.set(method, [...(this.failures.get(method) ?? []), code]);
  }

  /** Simulates a realtime change. */
  emit(table: AdminTable) {
    this.listeners.forEach((l) => l(table));
  }

  private async call(method: Method, args: unknown[]) {
    this.calls.push({ method, args });
    const queue = this.failures.get(method);
    const code = queue?.shift();
    if (code) throw new AdminApiError(code);
  }

  private compartment(id: string) {
    const c = this.compartments.find((x) => x.id === id);
    if (!c) throw new AdminApiError('not_found');
    return c;
  }

  private audit_(action: string, target: string, reason: string | null) {
    this.audit.unshift({ id: ++this.seq, actor_name: 'Admin LOKTA', action, target, reason, created_at: new Date().toISOString() });
  }

  async summary(): Promise<AdminSummary> {
    await this.call('summary', []);
    const inService = this.compartments.filter((c) => c.status !== 'maintenance');
    const occupied = this.compartments.filter((c) => c.status === 'occupied').length;
    const open = this.anomalyRows.filter((a) => !a.resolved_at);
    return {
      stations_total: this.stationRows.length,
      stations_online: this.stationRows.filter((s) => s.is_online).length,
      compartments_total: this.compartments.length,
      compartments_occupied: occupied,
      occupancy: inService.length ? Math.round((occupied / inService.length) * 100) / 100 : 0,
      active_orders: this.compartments.filter((c) => c.order_status && ACTIVE.includes(c.order_status)).length,
      open_anomalies: open.length,
      open_critical: open.filter((a) => a.severity === 'high').length,
    };
  }

  async stations(): Promise<AdminStation[]> {
    await this.call('stations', []);
    return this.stationRows
      .map((s) => {
        const cs = this.compartments.filter((c) => c.station_id === s.id);
        const temps = cs.map((c) => c.temperature_c).filter((t): t is number => t !== null);
        return {
          ...s,
          avg_temp_c: temps.length ? Math.round((temps.reduce((a, b) => a + b, 0) / temps.length) * 10) / 10 : null,
          compartments_total: cs.length,
          occupied: cs.filter((c) => c.status === 'occupied').length,
          available: cs.filter((c) => c.status === 'available').length,
          maintenance: cs.filter((c) => c.status === 'maintenance').length,
          open_anomalies: this.anomalyRows.filter((a) => a.station_id === s.id && !a.resolved_at).length,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async dailyStats(days: number): Promise<AdminDailyStat[]> {
    await this.call('dailyStats', [days]);
    if (days < 1 || days > 31) throw new AdminApiError('invalid_range');
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(Date.now() - (days - 1 - i) * 86_400_000);
      return { day: d.toISOString().slice(0, 10), orders: i + 1, dropoffs: i, pickups: Math.max(0, i - 1) };
    });
  }

  async stationCompartments(stationId: string): Promise<AdminCompartment[]> {
    await this.call('stationCompartments', [stationId]);
    return this.compartments
      .filter((c) => c.station_id === stationId)
      .sort((a, b) => a.number - b.number)
      .map(({ station_id: _, ...c }) => ({ ...c }));
  }

  async compartmentEvents(compartmentId: string, limit = 20): Promise<CompartmentEvent[]> {
    await this.call('compartmentEvents', [compartmentId, limit]);
    return [
      { id: 2, type: 'door_close', created_at: ago(60) },
      { id: 1, type: 'door_open', created_at: ago(61) },
    ].slice(0, limit);
  }

  async anomalies(filter: { openOnly: boolean; stationId?: string }): Promise<AdminAnomaly[]> {
    await this.call('anomalies', [filter]);
    return this.anomalyRows
      .filter((a) => (!filter.openOnly || !a.resolved_at) && (!filter.stationId || a.station_id === filter.stationId))
      .map((a) => ({ ...a }));
  }

  async unlock(compartmentId: string, reason: string) {
    await this.call('unlock', [compartmentId, reason]);
    if (!reason.trim()) throw new AdminApiError('reason_required');
    this.compartment(compartmentId);
    this.audit_('admin_unlock', compartmentId, reason.trim());
  }

  async setMaintenance(compartmentId: string, on: boolean, reason: string) {
    await this.call('setMaintenance', [compartmentId, on, reason]);
    if (!reason.trim()) throw new AdminApiError('reason_required');
    const c = this.compartment(compartmentId);
    if (on && c.status !== 'available') throw new AdminApiError('compartment_in_use');
    if (!on && c.status !== 'maintenance') throw new AdminApiError('invalid_status');
    c.status = on ? 'maintenance' : 'available';
    this.audit_(on ? 'set_maintenance' : 'clear_maintenance', compartmentId, reason.trim());
  }

  async resolveAnomaly(anomalyId: string, note?: string) {
    await this.call('resolveAnomaly', note === undefined ? [anomalyId] : [anomalyId, note]);
    const a = this.anomalyRows.find((x) => x.id === anomalyId);
    if (!a) throw new AdminApiError('not_found');
    if (a.resolved_at) throw new AdminApiError('already_resolved');
    a.resolved_at = new Date().toISOString();
    a.resolved_by_name = 'Admin LOKTA';
    this.audit_('resolve_anomaly', anomalyId, note?.trim() || null);
  }

  async upsertStation(input: AdminStationInput): Promise<string> {
    await this.call('upsertStation', [input]);
    if (!input.name.trim() || Math.abs(input.lat) > 90 || Math.abs(input.lng) > 180) throw new AdminApiError('invalid_station');
    if (input.id === null) {
      const id = `st-${++this.seq}`;
      this.stationRows.push({ id, name: input.name.trim(), type: input.type, address: input.address, lat: input.lat, lng: input.lng,
                           is_online: false, battery_pct: null, solar_watt: null, last_heartbeat_at: null });
      this.audit_('create_station', id, null);
      return id;
    }
    const s = this.stationRows.find((x) => x.id === input.id);
    if (!s) throw new AdminApiError('not_found');
    Object.assign(s, { name: input.name.trim(), type: input.type, address: input.address, lat: input.lat, lng: input.lng });
    this.audit_('update_station', s.id, null);
    return s.id;
  }

  async addCompartments(stationId: string, size: CompartmentSize, count: number): Promise<number> {
    await this.call('addCompartments', [stationId, size, count]);
    if (count < 1 || count > 20) throw new AdminApiError('invalid_range');
    const first = Math.max(0, ...this.compartments.filter((c) => c.station_id === stationId).map((c) => c.number)) + 1;
    for (let n = first; n < first + count; n++) this.compartments.push({ ...comp(stationId, n, 28), size });
    this.audit_('add_compartments', stationId, `${count} × ${size}`);
    return first;
  }

  async accounts(role: 'courier' | 'device'): Promise<AdminAccount[]> {
    await this.call('accounts', [role]);
    return this.accountRows.filter((a) => a.role === role).map((a) => ({ ...a }));
  }

  async createAccount(input: AdminAccountInput): Promise<string> {
    await this.call('createAccount', [input]);
    const email = input.email.trim().toLowerCase();
    if (input.password.length < 8) throw new AdminApiError('weak_password');
    if (this.accountRows.some((a) => a.email === email)) throw new AdminApiError('email_taken');
    if (input.role === 'device' && !input.stationId) throw new AdminApiError('invalid_station');
    if (input.role === 'device' && this.accountRows.some((a) => a.role === 'device' && a.station_id === input.stationId)) {
      throw new AdminApiError('station_has_device');
    }
    const id = `u-${++this.seq}`;
    this.accountRows.push({
      id, full_name: input.fullName, phone: input.phone || null, email, role: input.role,
      station_id: input.role === 'device' ? input.stationId : null,
      station_name: this.stationRows.find((s) => s.id === input.stationId)?.name ?? null,
      active: true, active_tasks: 0, delivered: 0,
    });
    this.audit_('create_account', email, null);
    return id;
  }

  async setAccountActive(userId: string, active: boolean) {
    await this.call('setAccountActive', [userId, active]);
    const a = this.accountRows.find((x) => x.id === userId);
    if (!a) throw new AdminApiError('forbidden');
    a.active = active;
    this.audit_(active ? 'enable_account' : 'disable_account', userId, null);
  }

  async auditLog(limit = 100): Promise<AuditEntry[]> {
    await this.call('auditLog', [limit]);
    return this.audit.slice(0, limit).map((e) => ({ ...e }));
  }

  subscribe(onChange: (table: AdminTable) => void) {
    this.listeners.add(onChange);
    return () => {
      this.listeners.delete(onChange);
    };
  }
}
