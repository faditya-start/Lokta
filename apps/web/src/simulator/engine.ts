import type { AccessErrorCode } from '@lokta/shared';
import type { CompartmentRow, SensorEvent, UnlockCommand, UnlockPurpose } from '../device/types';

export const DOOR_ANIMATION_MS = 600;
export const AUTO_PARCEL_MS = 2000;
export const AUTO_CLOSE_MS = 3500;
export const DOOR_LEFT_OPEN_MS = 60_000;
export const LOG_LIMIT = 200;
export const PENDING_COMMAND_WINDOW_MS = 60_000;
/** How long the kiosk shows why a customer QR was refused. */
export const REJECTED_MESSAGE_MS = 5000;

export type DoorPhase = 'locked' | 'opening' | 'open';

export type CompartmentView = CompartmentRow & {
  phase: DoorPhase;
  openedAt: number | null;
  purpose: UnlockPurpose | null;
};

export type KioskMessage =
  | { kind: 'idle' }
  | { kind: 'open'; number: number; purpose: UnlockPurpose }
  | { kind: 'door_left_open'; number: number }
  | { kind: 'rejected'; code: AccessErrorCode }
  | { kind: 'offline' };

export type LogEntry = { at: number; level: 'info' | 'warn' | 'error'; text: string };

export type LockerState = {
  station: { id: string; name: string } | null;
  compartments: Record<string, CompartmentView>;
  order: string[];
  online: boolean;
  autoMode: boolean;
  kiosk: KioskMessage;
  /** Last refused customer QR, shown on the kiosk for REJECTED_MESSAGE_MS. */
  rejected: { code: AccessErrorCode; at: number } | null;
  log: LogEntry[];
};

export type LockerEvent =
  | { type: 'loaded'; station: { id: string; name: string }; compartments: CompartmentRow[]; now: number }
  | { type: 'unlock_command'; command: UnlockCommand; now: number }
  | { type: 'door_opened'; compartmentId: string; now: number }
  | { type: 'parcel'; compartmentId: string; present: boolean; now: number }
  | { type: 'door_closed'; compartmentId: string; now: number }
  | { type: 'remote_update'; row: CompartmentRow; now: number }
  | { type: 'connection'; online: boolean; now: number }
  | { type: 'set_auto'; on: boolean; now: number }
  | { type: 'tick'; now: number }
  | { type: 'redeem_rejected'; code: AccessErrorCode; now: number }
  | { type: 'log'; level: LogEntry['level']; text: string; now: number }
  | { type: 'report_failed'; compartmentId: string; event: SensorEvent; message: string; now: number };

/** A LockerEvent without its timestamp — what UI code dispatches. */
export type LockerInput = LockerEvent extends infer E ? (E extends LockerEvent ? Omit<E, 'now'> : never) : never;

export type Effect =
  | { kind: 'report'; compartmentId: string; event: SensorEvent }
  | { kind: 'schedule'; afterMs: number; event: LockerEvent };

export const initialLockerState: LockerState = {
  station: null,
  compartments: {},
  order: [],
  online: false,
  autoMode: false,
  kiosk: { kind: 'idle' },
  rejected: null,
  log: [],
};

const PURPOSE_LABEL: Record<UnlockPurpose, string> = { dropoff: 'drop-off', pickup: 'pengambilan', admin: 'operator' };

function log(state: LockerState, at: number, level: LogEntry['level'], text: string): LockerState {
  return { ...state, log: [{ at, level, text }, ...state.log].slice(0, LOG_LIMIT) };
}

function patch(state: LockerState, id: string, changes: Partial<CompartmentView>): LockerState {
  const current = state.compartments[id];
  if (!current) return state;
  return { ...state, compartments: { ...state.compartments, [id]: { ...current, ...changes } } };
}

export function kioskMessage(state: LockerState, now: number): KioskMessage {
  if (!state.online) return { kind: 'offline' };
  const open = state.order
    .map((id) => state.compartments[id]!)
    .filter((c) => c.phase === 'open' && c.openedAt !== null);
  const stale = open.find((c) => now - (c.openedAt as number) > DOOR_LEFT_OPEN_MS);
  if (stale) return { kind: 'door_left_open', number: stale.number };
  if (state.rejected && now - state.rejected.at < REJECTED_MESSAGE_MS) return { kind: 'rejected', code: state.rejected.code };
  const latest = open.reduce<CompartmentView | null>(
    (a, c) => (a === null || (c.openedAt as number) > (a.openedAt as number) ? c : a),
    null,
  );
  if (latest) return { kind: 'open', number: latest.number, purpose: latest.purpose ?? 'admin' };
  return { kind: 'idle' };
}

function step(state: LockerState, event: LockerEvent): { state: LockerState; effects: Effect[] } {
  const { now } = event;
  switch (event.type) {
    case 'loaded': {
      const sorted = [...event.compartments].sort((a, b) => a.number - b.number);
      const compartments: Record<string, CompartmentView> = {};
      for (const row of sorted) {
        const open = row.door_state === 'open';
        compartments[row.id] = { ...row, phase: open ? 'open' : 'locked', openedAt: open ? now : null, purpose: null };
      }
      const next: LockerState = {
        // stays offline until the link reports healthy (realtime subscribed, heartbeat ok)
        ...state, station: event.station, compartments, order: sorted.map((r) => r.id), online: false,
      };
      return { state: log(next, now, 'info', `Terhubung sebagai ${event.station.name} (${sorted.length} kompartemen)`), effects: [] };
    }

    case 'unlock_command': {
      const c = state.compartments[event.command.compartment_id];
      if (!c) return { state: log(state, now, 'warn', 'Perintah buka untuk kompartemen tidak dikenal'), effects: [] };
      if (c.phase === 'open') {
        return {
          state: log(state, now, 'warn', `Loker #${c.number} sudah terbuka`),
          effects: [{ kind: 'report', compartmentId: c.id, event: 'door_open' }],
        };
      }
      if (c.phase === 'opening') return { state: log(state, now, 'warn', `Loker #${c.number} sedang dibuka`), effects: [] };
      // a door is opening: an earlier QR refusal no longer describes what is happening
      const next = { ...patch(state, c.id, { phase: 'opening', purpose: event.command.purpose }), rejected: null };
      return {
        state: log(next, now, 'info', `Perintah buka loker #${c.number} (${PURPOSE_LABEL[event.command.purpose]})`),
        effects: [{
          kind: 'schedule', afterMs: DOOR_ANIMATION_MS,
          event: { type: 'door_opened', compartmentId: c.id, now: now + DOOR_ANIMATION_MS },
        }],
      };
    }

    case 'door_opened': {
      const c = state.compartments[event.compartmentId];
      if (!c || c.phase === 'open') return { state, effects: [] };
      const next = patch(state, c.id, { phase: 'open', door_state: 'open', openedAt: now });
      const effects: Effect[] = [{ kind: 'report', compartmentId: c.id, event: 'door_open' }];
      if (state.autoMode) {
        if (c.purpose === 'dropoff' || c.purpose === 'pickup') {
          effects.push({
            kind: 'schedule', afterMs: AUTO_PARCEL_MS,
            event: { type: 'parcel', compartmentId: c.id, present: c.purpose === 'dropoff', now: now + AUTO_PARCEL_MS },
          });
        }
        effects.push({
          kind: 'schedule', afterMs: AUTO_CLOSE_MS,
          event: { type: 'door_closed', compartmentId: c.id, now: now + AUTO_CLOSE_MS },
        });
      }
      return { state: log(next, now, 'info', `Pintu loker #${c.number} terbuka`), effects };
    }

    case 'parcel': {
      const c = state.compartments[event.compartmentId];
      if (!c || c.phase !== 'open' || c.has_parcel === event.present) return { state, effects: [] };
      const next = patch(state, c.id, { has_parcel: event.present });
      return {
        state: log(next, now, 'info', event.present ? `Sensor: paket masuk loker #${c.number}` : `Sensor: paket diambil dari loker #${c.number}`),
        effects: [{ kind: 'report', compartmentId: c.id, event: event.present ? 'parcel_in' : 'parcel_out' }],
      };
    }

    case 'door_closed': {
      const c = state.compartments[event.compartmentId];
      if (!c || c.phase !== 'open') return { state, effects: [] };
      const next = patch(state, c.id, { phase: 'locked', door_state: 'locked', openedAt: null, purpose: null });
      return {
        state: log(next, now, 'info', `Pintu loker #${c.number} ditutup dan terkunci`),
        effects: [{ kind: 'report', compartmentId: c.id, event: 'door_close' }],
      };
    }

    case 'remote_update': {
      const c = state.compartments[event.row.id];
      if (!c) return { state, effects: [] };
      return {
        state: patch(state, c.id, {
          status: event.row.status, has_parcel: event.row.has_parcel, temperature_c: event.row.temperature_c,
        }),
        effects: [],
      };
    }

    case 'connection': {
      if (state.online === event.online) return { state, effects: [] };
      const next = { ...state, online: event.online };
      return { state: log(next, now, event.online ? 'info' : 'warn', event.online ? 'Kembali online' : 'Koneksi terputus'), effects: [] };
    }

    case 'set_auto':
      return {
        state: log({ ...state, autoMode: event.on }, now, 'info', event.on ? 'Mode otomatis aktif' : 'Mode otomatis mati'),
        effects: [],
      };

    case 'tick':
      return { state, effects: [] };

    case 'log':
      return { state: log(state, now, event.level, event.text), effects: [] };

    case 'redeem_rejected':
      return {
        state: log({ ...state, rejected: { code: event.code, at: now } }, now, 'warn', `QR pelanggan ditolak: ${event.code}`),
        effects: [],
      };

    case 'report_failed': {
      const c = state.compartments[event.compartmentId];
      return {
        state: log(state, now, 'error', `Gagal melapor ${event.event} loker #${c?.number ?? '?'}: ${event.message}`),
        effects: [],
      };
    }
  }
}

export function reduce(state: LockerState, event: LockerEvent): { state: LockerState; effects: Effect[] } {
  const result = step(state, event);
  const kiosk = kioskMessage(result.state, event.now);
  const same = JSON.stringify(kiosk) === JSON.stringify(result.state.kiosk);
  return same ? result : { state: { ...result.state, kiosk }, effects: result.effects };
}
