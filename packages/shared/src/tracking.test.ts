import { describe, expect, it } from 'vitest';
import { etaMinutes, routePoints, sizeForItemCount, type OrderTracking } from './tracking';

const station = { id: 'st', name: 'MRT Fatmawati', lat: -6.29245, lng: 106.79295 };

describe('etaMinutes', () => {
  it('straight-line distance at 25 km/h, rounded up', () => {
    // ~5.2 km north of the station
    expect(etaMinutes({ lat: -6.2457, lng: 106.79295 }, station)).toBe(13);
  });
  it('at least one minute', () => {
    expect(etaMinutes(station, station)).toBe(1);
  });
});

describe('routePoints', () => {
  const base: OrderTracking = {
    status: 'in_transit',
    station,
    waypoints: [
      { label: 'Gudang Penjual', lat: -6.3017, lng: 106.6527, at: '2026-11-27T01:00:00Z' },
      { label: 'Transit Hub', lat: -6.2615, lng: 106.8106, at: '2026-11-27T02:00:00Z' },
    ],
    courier: { lat: -6.27, lng: 106.8, updated_at: '2026-11-27T03:00:00Z' },
    compartment: null,
  };

  it('waypoints, then the courier, then the station', () => {
    expect(routePoints(base).map((p) => p.kind)).toEqual(['waypoint', 'waypoint', 'courier', 'station']);
    expect(routePoints(base).at(-1)).toMatchObject({ label: 'MRT Fatmawati' });
  });
  it('skips the courier when there is no position', () => {
    expect(routePoints({ ...base, courier: null }).map((p) => p.kind)).toEqual(['waypoint', 'waypoint', 'station']);
  });
});

it('sizeForItemCount', () => {
  expect([1, 2, 3, 4, 0].map(sizeForItemCount)).toEqual(['S', 'M', 'M', 'L', 'S']);
});
