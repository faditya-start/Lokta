import { rankStations, scoreStation, type AdvisorReason, type LatLng, type StationScore } from '@lokta/shared';
import type { StationOption } from '../../api/types';
import { t } from '../../i18n';

export type RankedStation = { station: StationOption; score: StationScore; recommended: boolean };

/**
 * Stations for the list and map: AI Locker Advisor picks (top 3, best first), then every
 * other station by distance — offline or full stations stay visible but are never recommended.
 */
export function rankForDisplay(user: LatLng, stations: StationOption[]): RankedStation[] {
  const recommended = rankStations(user, stations);
  const picked = new Set(recommended.map((r) => r.stationId));
  const byId = new Map(stations.map((s) => [s.stationId, s]));

  const top = recommended.map((score) => ({ station: byId.get(score.stationId)!, score, recommended: true }));
  const rest = stations
    .filter((s) => !picked.has(s.stationId))
    .map((station) => ({ station, score: scoreStation(user, station), recommended: false }))
    .sort((a, b) => a.score.distanceKm - b.score.distanceKm);
  return [...top, ...rest];
}

const REASON_KEY = {
  nearest: 'advisor.nearest',
  many_available: 'advisor.many_available',
  almost_full: 'advisor.almost_full',
  no_incident: 'advisor.no_incident',
  offline: 'advisor.offline',
  no_size: 'advisor.no_size',
} as const satisfies Record<AdvisorReason, string>;

export function reasonLabel(reason: AdvisorReason): string {
  return t(REASON_KEY[reason]);
}
