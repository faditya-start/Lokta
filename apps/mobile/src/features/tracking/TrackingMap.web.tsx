import type { RoutePoint } from '@lokta/shared';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polyline, Text as SvgText } from 'react-native-svg';
import { useT } from '../../i18n';
import { theme } from '../../theme';

const W = 300;
const H = 180;
const PAD = 18;

/** Web: no map tiles (no third-party service); the route drawn to scale in a box. */
export function TrackingMap({ points }: { points: RoutePoint[] }) {
  const t = useT();
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const span = Math.max(maxLat - minLat, maxLng - minLng, 0.01);
  const x = (lng: number) => PAD + ((lng - minLng) / span) * (W - 2 * PAD);
  const y = (lat: number) => H - PAD - ((lat - minLat) / span) * (H - 2 * PAD);
  const color = (p: RoutePoint) => (p.kind === 'courier' ? '#F97316' : p.kind === 'station' ? theme.colors.navy : '#94A3B8');

  return (
    <View accessible accessibilityLabel={t('tracking.map_label')} style={styles.box}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Polyline points={points.map((p) => `${x(p.lng)},${y(p.lat)}`).join(' ')} fill="none" stroke={theme.colors.navy} strokeWidth={2} strokeDasharray="5,4" />
        {points.map((p, i) => (
          <Circle key={`c${i}`} cx={x(p.lng)} cy={y(p.lat)} r={p.kind === 'waypoint' ? 4 : 7} fill={color(p)} />
        ))}
        {points.map((p, i) =>
          p.kind === 'waypoint' ? null : (
            <SvgText key={`t${i}`} x={x(p.lng) + 9} y={y(p.lat) + 4} fontSize={10} fill={theme.colors.text}>
              {p.kind === 'courier' ? t('tracking.courier') : p.label}
            </SvgText>
          ),
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { backgroundColor: '#EEF4FB', borderRadius: theme.radius.card, overflow: 'hidden' },
});
