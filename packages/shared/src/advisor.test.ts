import { expect, it } from 'vitest';
import { haversineKm, rankStations, scoreStation, type StationStats } from './advisor';

const user = { lat: -6.2925, lng: 106.7975 };
const base: StationStats = {
  stationId: 'a', lat: -6.2925, lng: 106.7975, isOnline: true,
  availableOfSize: 5, totalOfSize: 10, predictedOccupancy: 0.2, anomalies30d: 0,
};

it('haversine ~1.11 km per 0.01° latitude', () => {
  expect(haversineKm({ lat: 0, lng: 0 }, { lat: 0.01, lng: 0 })).toBeCloseTo(1.112, 2);
});

it('scores a station at the user location', () => {
  // 0.45*1 + 0.35*(0.5*0.8) + 0.20*1 = 0.79 → 79
  expect(scoreStation(user, base).score).toBe(79);
});

it('offline station is ineligible and scores security 0', () => {
  const r = scoreStation(user, { ...base, isOnline: false });
  expect(r.eligible).toBe(false);
  expect(r.reasons).toContain('offline');
  expect(r.score).toBe(59);
});

it('station without the requested size is ineligible', () => {
  expect(scoreStation(user, { ...base, availableOfSize: 0 }).reasons).toContain('no_size');
});

it('station beyond radius is ineligible', () => {
  expect(scoreStation(user, { ...base, lat: user.lat + 0.1 }).eligible).toBe(false);
});

it('ranks top 3 eligible, ties broken by distance, marks nearest', () => {
  const s = (id: string, dLat: number, extra: Partial<StationStats> = {}): StationStats =>
    ({ ...base, stationId: id, lat: user.lat + dLat, ...extra });
  const ranked = rankStations(user, [
    s('far', 0.03), s('near', 0.005), s('off', 0, { isOnline: false }), s('mid', 0.01), s('full', 0, { availableOfSize: 0 }),
  ]);
  expect(ranked.map((r) => r.stationId)).toEqual(['near', 'mid', 'far']);
  expect(ranked[0]?.reasons).toContain('nearest');
});
