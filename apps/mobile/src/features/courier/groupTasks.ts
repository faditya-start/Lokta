import type { CompartmentSize } from '@lokta/shared';
import type { CourierTask } from '../../api/types';

export type StationGroup = {
  station: CourierTask['station'];
  tasks: CourierTask[];
  sizes: Record<CompartmentSize, number>;
};

/** One card per station: in-transit parcels (already with the courier) before seller pickups. */
export function groupTasksByStation(tasks: CourierTask[]): StationGroup[] {
  const byId = new Map<string, StationGroup>();
  for (const task of tasks) {
    let group = byId.get(task.station.id);
    if (!group) {
      group = { station: task.station, tasks: [], sizes: { S: 0, M: 0, L: 0 } };
      byId.set(task.station.id, group);
    }
    group.tasks.push(task);
    group.sizes[task.size] += 1;
  }
  const rank = (t: CourierTask) => (t.status === 'in_transit' ? 0 : 1);
  return [...byId.values()]
    .map((g) => ({ ...g, tasks: [...g.tasks].sort((a, b) => rank(a) - rank(b)) }))
    .sort((a, b) => a.station.name.localeCompare(b.station.name));
}

export function sizeSummary(sizes: Record<CompartmentSize, number>): string {
  return (['S', 'M', 'L'] as const)
    .filter((s) => sizes[s] > 0)
    .map((s) => `${sizes[s]} ${s}`)
    .join(' · ');
}

export function directionsUrl(station: { lat: number; lng: number }): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${station.lat},${station.lng}`;
}
