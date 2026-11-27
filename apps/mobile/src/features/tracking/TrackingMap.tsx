import type { RoutePoint } from '@lokta/shared';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { useT } from '../../i18n';
import { theme } from '../../theme';

/** Native: a real map with the parcel's route, the courier and the station. */
export function TrackingMap({ points }: { points: RoutePoint[] }) {
  const t = useT();
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const region = {
    latitude: (Math.min(...lats) + Math.max(...lats)) / 2,
    longitude: (Math.min(...lngs) + Math.max(...lngs)) / 2,
    latitudeDelta: Math.max(0.02, (Math.max(...lats) - Math.min(...lats)) * 1.4),
    longitudeDelta: Math.max(0.02, (Math.max(...lngs) - Math.min(...lngs)) * 1.4),
  };
  return (
    <View accessible accessibilityLabel={t('tracking.map_label')} style={styles.box}>
      <MapView style={StyleSheet.absoluteFill} initialRegion={region}>
        <Polyline coordinates={points.map((p) => ({ latitude: p.lat, longitude: p.lng }))} strokeColor={theme.colors.navy} strokeWidth={3} />
        {points.map((p, i) => (
          <Marker
            key={i}
            coordinate={{ latitude: p.lat, longitude: p.lng }}
            title={p.kind === 'courier' ? t('tracking.courier') : p.label}
            pinColor={p.kind === 'courier' ? 'orange' : p.kind === 'station' ? 'navy' : 'gray'}
          />
        ))}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: 200, borderRadius: theme.radius.card, overflow: 'hidden' },
});
