import type { CompartmentRow } from '../device/types';

export const station = { id: '6f1c2a40-0000-4000-8000-000000000001', name: 'MRT Fatmawati' };

/** Compartments #12 S, #13 M (empty, reserved), #14 L (holds a parcel). */
export function seedRows(overrides: Record<string, Partial<CompartmentRow>> = {}): CompartmentRow[] {
  const rows: CompartmentRow[] = [
    { id: 'c12', number: 12, size: 'S', status: 'available', door_state: 'locked', has_parcel: false, temperature_c: 28 },
    { id: 'c13', number: 13, size: 'M', status: 'reserved', door_state: 'locked', has_parcel: false, temperature_c: 29 },
    { id: 'c14', number: 14, size: 'L', status: 'occupied', door_state: 'locked', has_parcel: true, temperature_c: 30 },
  ];
  return rows.map((r) => ({ ...r, ...overrides[r.id] }));
}
