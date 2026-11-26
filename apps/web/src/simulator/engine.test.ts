import type { CompartmentRow, UnlockCommand, UnlockPurpose } from '../device/types';
import { initialLockerState, reduce, type LockerState } from './engine';

function rows(extraFirst: Partial<CompartmentRow> = {}): CompartmentRow[] {
  const base = (id: string, number: number, size: CompartmentRow['size']): CompartmentRow => ({
    id, number, size, status: 'available', door_state: 'locked', has_parcel: false, temperature_c: 28,
  });
  return [{ ...base('c1', 1, 'S'), ...extraFirst }, base('c2', 2, 'M'), base('c3', 3, 'L')];
}

const loadedOffline = (extra: Partial<CompartmentRow> = {}): LockerState =>
  reduce(initialLockerState, {
    type: 'loaded', station: { id: 'st', name: 'MRT Fatmawati' }, compartments: rows(extra), now: 0,
  }).state;

/** Loaded and connected — the normal running state. */
const loaded = (extra: Partial<CompartmentRow> = {}): LockerState =>
  reduce(loadedOffline(extra), { type: 'connection', online: true, now: 0 }).state;

const cmd = (purpose: UnlockPurpose = 'pickup', compartment_id = 'c2'): UnlockCommand => ({
  id: 'cmd1', compartment_id, purpose, status: 'pending', created_at: '',
});

function openDoor(state: LockerState, purpose: UnlockPurpose = 'pickup', id = 'c2', at = 1): LockerState {
  const a = reduce(state, { type: 'unlock_command', command: cmd(purpose, id), now: at }).state;
  return reduce(a, { type: 'door_opened', compartmentId: id, now: at + 600 }).state;
}

it('opens a door with animation then reports door_open', () => {
  const a = reduce(loaded(), { type: 'unlock_command', command: cmd(), now: 1 });
  expect(a.state.compartments.c2!.phase).toBe('opening');
  expect(a.effects).toEqual([
    { kind: 'schedule', afterMs: 600, event: { type: 'door_opened', compartmentId: 'c2', now: 601 } },
  ]);
  const b = reduce(a.state, { type: 'door_opened', compartmentId: 'c2', now: 601 });
  expect(b.state.compartments.c2!.door_state).toBe('open');
  expect(b.effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'door_open' }]);
  expect(b.state.kiosk).toEqual({ kind: 'open', number: 2, purpose: 'pickup' });
});

it('reports parcel and close only while the door is open', () => {
  const closed = loaded();
  expect(reduce(closed, { type: 'parcel', compartmentId: 'c2', present: true, now: 1 }).effects).toEqual([]);
  expect(reduce(closed, { type: 'door_closed', compartmentId: 'c2', now: 1 }).effects).toEqual([]);

  const open = openDoor(closed, 'dropoff');
  expect(reduce(open, { type: 'parcel', compartmentId: 'c2', present: true, now: 700 }).effects).toEqual([
    { kind: 'report', compartmentId: 'c2', event: 'parcel_in' },
  ]);
  const shut = reduce(open, { type: 'door_closed', compartmentId: 'c2', now: 800 });
  expect(shut.effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'door_close' }]);
  expect(shut.state.kiosk).toEqual({ kind: 'idle' });
});

it('does not report a parcel change that did not happen', () => {
  const open = openDoor(loaded(), 'pickup');
  expect(reduce(open, { type: 'parcel', compartmentId: 'c2', present: false, now: 700 }).effects).toEqual([]);
});

it('does not re-animate an already open door but re-reports door_open', () => {
  const open = openDoor(loaded());
  const again = reduce(open, { type: 'unlock_command', command: { ...cmd(), id: 'cmd2' }, now: 900 });
  expect(again.state.compartments.c2!.phase).toBe('open');
  expect(again.effects).toEqual([{ kind: 'report', compartmentId: 'c2', event: 'door_open' }]);
});

it('does nothing extra for a command while the door is still opening', () => {
  const opening = reduce(loaded(), { type: 'unlock_command', command: cmd(), now: 1 }).state;
  expect(reduce(opening, { type: 'unlock_command', command: cmd(), now: 2 }).effects).toEqual([]);
});

it('auto mode drops a parcel for dropoff and closes the door', () => {
  const auto = reduce(loaded(), { type: 'set_auto', on: true, now: 0 }).state;
  const s = reduce(auto, { type: 'unlock_command', command: cmd('dropoff'), now: 1 }).state;
  const r = reduce(s, { type: 'door_opened', compartmentId: 'c2', now: 601 });
  expect(r.effects).toContainEqual({
    kind: 'schedule', afterMs: 2000, event: { type: 'parcel', compartmentId: 'c2', present: true, now: 2601 },
  });
  expect(r.effects).toContainEqual({
    kind: 'schedule', afterMs: 3500, event: { type: 'door_closed', compartmentId: 'c2', now: 4101 },
  });
});

it('auto mode does not touch parcels for admin unlocks', () => {
  const auto = reduce(loaded(), { type: 'set_auto', on: true, now: 0 }).state;
  const s = reduce(auto, { type: 'unlock_command', command: cmd('admin'), now: 1 }).state;
  const r = reduce(s, { type: 'door_opened', compartmentId: 'c2', now: 601 });
  const scheduled = r.effects.filter((e) => e.kind === 'schedule');
  expect(scheduled).toEqual([
    { kind: 'schedule', afterMs: 3500, event: { type: 'door_closed', compartmentId: 'c2', now: 4101 } },
  ]);
});

it('warns when a door stays open longer than 60 s', () => {
  const open = openDoor(loaded()); // opened at 601
  expect(reduce(open, { type: 'tick', now: 60_601 }).state.kiosk).toEqual({ kind: 'open', number: 2, purpose: 'pickup' });
  expect(reduce(open, { type: 'tick', now: 60_602 }).state.kiosk).toEqual({ kind: 'door_left_open', number: 2 });
});

it('restores an open door from the database on load', () => {
  const s = loaded({ door_state: 'open' });
  expect(s.compartments.c1!.phase).toBe('open');
  expect(s.order).toEqual(['c1', 'c2', 'c3']);
});

it('starts offline until the link reports healthy, without a disconnect log', () => {
  const s = loadedOffline();
  expect(s.online).toBe(false);
  expect(s.kiosk).toEqual({ kind: 'offline' });
  const still = reduce(s, { type: 'connection', online: false, now: 1 }).state;
  expect(still.log.some((e) => e.text === 'Koneksi terputus')).toBe(false);
  expect(reduce(s, { type: 'connection', online: true, now: 1 }).state.kiosk).toEqual({ kind: 'idle' });
});

it('ignores unknown compartments and caps the log', () => {
  expect(reduce(loaded(), { type: 'unlock_command', command: cmd('pickup', 'nope'), now: 1 }).effects).toEqual([]);
  let s = loaded();
  for (let i = 0; i < 250; i++) s = reduce(s, { type: 'set_auto', on: i % 2 === 0, now: i }).state;
  expect(s.log).toHaveLength(200);
  expect(s.log[0]!.at).toBe(249);
});

it('shows offline above everything else', () => {
  const open = openDoor(loaded());
  expect(reduce(open, { type: 'connection', online: false, now: 700 }).state.kiosk).toEqual({ kind: 'offline' });
});

it('remote updates do not override a local opening animation', () => {
  const opening = reduce(loaded(), { type: 'unlock_command', command: cmd(), now: 1 }).state;
  const r = reduce(opening, {
    type: 'remote_update',
    row: { id: 'c2', number: 2, size: 'M', status: 'occupied', door_state: 'locked', has_parcel: true, temperature_c: 30 },
    now: 2,
  });
  expect(r.state.compartments.c2!.phase).toBe('opening');
  expect(r.state.compartments.c2!.has_parcel).toBe(true);
  expect(r.state.compartments.c2!.status).toBe('occupied');
});

it('shows a rejection for 5 s, then falls back', () => {
  const s = reduce(loaded(), { type: 'redeem_rejected', code: 'overdue_fee_unpaid', now: 1000 }).state;
  expect(s.kiosk).toEqual({ kind: 'rejected', code: 'overdue_fee_unpaid' });
  expect(reduce(s, { type: 'tick', now: 5999 }).state.kiosk).toEqual({ kind: 'rejected', code: 'overdue_fee_unpaid' });
  expect(reduce(s, { type: 'tick', now: 6001 }).state.kiosk).toEqual({ kind: 'idle' });
});

it('offline still wins over a rejection', () => {
  const s = reduce(loaded(), { type: 'redeem_rejected', code: 'access_revoked', now: 1000 }).state;
  expect(reduce(s, { type: 'connection', online: false, now: 1100 }).state.kiosk).toEqual({ kind: 'offline' });
});

it('records free-form log lines', () => {
  const s = reduce(loaded(), { type: 'log', level: 'error', text: 'QR pelanggan: network', now: 5 }).state;
  expect(s.log[0]).toEqual({ at: 5, level: 'error', text: 'QR pelanggan: network' });
});

it('a door opening clears an earlier rejection message', () => {
  const rejected = reduce(loaded(), { type: 'redeem_rejected', code: 'access_revoked', now: 1000 }).state;
  const unlocking = reduce(rejected, {
    type: 'unlock_command', command: { id: 'k9', compartment_id: 'c2', purpose: 'pickup', status: 'pending', created_at: '' }, now: 2000,
  }).state;
  const opened = reduce(unlocking, { type: 'door_opened', compartmentId: 'c2', now: 2600 }).state;
  expect(opened.kiosk).toEqual({ kind: 'open', number: 2, purpose: 'pickup' });
});
