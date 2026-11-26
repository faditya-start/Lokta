import type { LatLng } from '@lokta/shared';
import MapView, { Marker } from 'react-native-maps';
import { theme } from '../../theme';
import type { RankedStation } from './rank';

type Props = { user: LatLng; stations: RankedStation[]; onSelect: (stationId: string) => void };

export function StationMap({ user, stations, onSelect }: Props) {
  return (
    <MapView
      style={{ height: 260, borderRadius: theme.radius.card }}
      showsUserLocation
      initialRegion={{ latitude: user.lat, longitude: user.lng, latitudeDelta: 0.08, longitudeDelta: 0.08 }}
    >
      {stations.map((r, i) => (
        <Marker
          key={r.station.stationId}
          coordinate={{ latitude: r.station.lat, longitude: r.station.lng }}
          title={r.station.name}
          pinColor={i === 0 && r.recommended ? theme.colors.success : r.station.isOnline ? theme.colors.navy : theme.colors.muted}
          onCalloutPress={() => onSelect(r.station.stationId)}
        />
      ))}
    </MapView>
  );
}
