export type LatLng = { lat: number; lng: number };

export type StationStats = {
  stationId: string;
  lat: number;
  lng: number;
  isOnline: boolean;
  availableOfSize: number;
  totalOfSize: number;
  /** 0..1, default 0.5 when there is no history */
  predictedOccupancy: number;
  anomalies30d: number;
};

export type AdvisorConfig = {
  wDistance: number;
  wAvailability: number;
  wSecurity: number;
  radiusKm: number;
};

export const DEFAULT_ADVISOR_CONFIG: AdvisorConfig = {
  wDistance: 0.45,
  wAvailability: 0.35,
  wSecurity: 0.2,
  radiusKm: 5,
};

export type AdvisorReason =
  | 'nearest'
  | 'many_available'
  | 'almost_full'
  | 'no_incident'
  | 'offline'
  | 'no_size';

export type StationScore = {
  stationId: string;
  /** 0..100, one decimal */
  score: number;
  distanceKm: number;
  eligible: boolean;
  reasons: AdvisorReason[];
};

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const round1 = (x: number) => Math.round(x * 10) / 10;

export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

export function scoreStation(
  user: LatLng,
  s: StationStats,
  cfg: AdvisorConfig = DEFAULT_ADVISOR_CONFIG,
): StationScore {
  const distanceKm = haversineKm(user, s);
  const ratio = s.totalOfSize === 0 ? 0 : s.availableOfSize / s.totalOfSize;

  const sDistance = Math.max(0, 1 - distanceKm / cfg.radiusKm);
  const sAvailability = ratio * (1 - s.predictedOccupancy);
  const sSecurity = s.isOnline ? 1 - Math.min(1, s.anomalies30d / 5) : 0;
  const score = round1(100 * (cfg.wDistance * sDistance + cfg.wAvailability * sAvailability + cfg.wSecurity * sSecurity));

  const reasons: AdvisorReason[] = [];
  if (!s.isOnline) reasons.push('offline');
  if (s.availableOfSize === 0) reasons.push('no_size');
  else if (ratio < 0.2) reasons.push('almost_full');
  else if (ratio >= 0.5) reasons.push('many_available');
  if (s.isOnline && s.anomalies30d === 0) reasons.push('no_incident');

  const eligible = s.isOnline && s.availableOfSize > 0 && distanceKm <= cfg.radiusKm;
  return { stationId: s.stationId, score, distanceKm, eligible, reasons };
}

export function rankStations(
  user: LatLng,
  stations: StationStats[],
  cfg: AdvisorConfig = DEFAULT_ADVISOR_CONFIG,
  limit = 3,
): StationScore[] {
  const eligible = stations.map((s) => scoreStation(user, s, cfg)).filter((r) => r.eligible);
  if (eligible.length === 0) return [];

  const nearest = eligible.reduce((a, b) => (b.distanceKm < a.distanceKm ? b : a));
  nearest.reasons = ['nearest', ...nearest.reasons];

  return eligible
    .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
    .slice(0, limit);
}
