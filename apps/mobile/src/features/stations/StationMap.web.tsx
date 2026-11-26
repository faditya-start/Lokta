import type { LatLng } from '@lokta/shared';
import type { RankedStation } from './rank';

type Props = { user: LatLng; stations: RankedStation[]; onSelect: (stationId: string) => void };

/** react-native-maps has no web build; on web the station list below the map stands in for it. */
export function StationMap(_props: Props) {
  return null;
}
