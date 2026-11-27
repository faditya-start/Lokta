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

export type AdminTable = 'stations' | 'compartments' | 'anomalies' | 'orders';

export type CompartmentEvent = { id: number; type: string; created_at: string };

export type AuditEntry = {
  id: number;
  actor_name: string | null;
  action: string;
  target: string | null;
  reason: string | null;
  created_at: string;
};

export class AdminApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string = code) {
    super(message);
    this.code = code;
    this.name = 'AdminApiError';
  }
}

export interface AdminApi {
  summary(): Promise<AdminSummary>;
  stations(): Promise<AdminStation[]>;
  dailyStats(days: number): Promise<AdminDailyStat[]>;
  stationCompartments(stationId: string): Promise<AdminCompartment[]>;
  /** Newest first; default 20. */
  compartmentEvents(compartmentId: string, limit?: number): Promise<CompartmentEvent[]>;
  anomalies(filter: { openOnly: boolean; stationId?: string }): Promise<AdminAnomaly[]>;
  unlock(compartmentId: string, reason: string): Promise<void>;
  setMaintenance(compartmentId: string, on: boolean, reason: string): Promise<void>;
  resolveAnomaly(anomalyId: string, note?: string): Promise<void>;
  upsertStation(input: AdminStationInput): Promise<string>;
  /** Returns the first new compartment number. */
  addCompartments(stationId: string, size: CompartmentSize, count: number): Promise<number>;
  accounts(role: 'courier' | 'device'): Promise<AdminAccount[]>;
  createAccount(input: AdminAccountInput): Promise<string>;
  setAccountActive(userId: string, active: boolean): Promise<void>;
  /** Newest first; default 100. */
  auditLog(limit?: number): Promise<AuditEntry[]>;
  /** Realtime changes on stations, compartments, anomalies and orders. */
  subscribe(onChange: (table: AdminTable) => void): () => void;
}
