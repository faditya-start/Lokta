import type { CourierTask } from '../src/api/types';
import { groupTasksByStation } from '../src/features/courier/groupTasks';

const station = (id: string, name: string) => ({ id, name, lat: -6.2, lng: 106.8 });
const task = (code: string, status: CourierTask['status'], size: CourierTask['size'], st: CourierTask['station']): CourierTask => ({
  id: 'o-' + code,
  code,
  status,
  size,
  shop_name: null,
  package_ref: null,
  total: 0,
  reserved_until: null,
  ready_at: null,
  created_at: '2026-11-27T00:00:00Z',
  station: st,
  compartment: { number: 1 },
  courier_id: null,
});

it('groups tasks per station, sorted by name, in-transit first, with a size summary', () => {
  const fat = station('st-f', 'MRT Fatmawati');
  const cip = station('st-c', 'MRT Cipete');
  const groups = groupTasksByStation([
    task('A1', 'awaiting_dropoff', 'S', fat),
    task('A2', 'in_transit', 'M', fat),
    task('A3', 'awaiting_dropoff', 'S', cip),
    task('A4', 'in_transit', 'S', fat),
  ]);
  expect(groups.map((g) => g.station.name)).toEqual(['MRT Cipete', 'MRT Fatmawati']);
  expect(groups[1]!.tasks.map((t) => t.code)).toEqual(['A2', 'A4', 'A1']);
  expect(groups[1]!.sizes).toEqual({ S: 2, M: 1, L: 0 });
  expect(groups[0]!.sizes).toEqual({ S: 1, M: 0, L: 0 });
});
