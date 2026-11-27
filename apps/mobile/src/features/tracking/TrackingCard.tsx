import { etaMinutes, routePoints, type OrderTracking } from '@lokta/shared';
import { StyleSheet, Text, View } from 'react-native';
import { Card, SectionTitle } from '../../components/Card';
import { getLanguage, useT } from '../../i18n';
import { formatTime } from '../../lib/format';
import { theme } from '../../theme';
import { TrackingMap } from './TrackingMap';

/** Lacak paket (TRK-3): route map, the courier's arrival estimate, and the journey waypoints. */
export function TrackingCard({ tracking }: { tracking: OrderTracking }) {
  const t = useT();
  const points = routePoints(tracking);
  return (
    <Card tone="white">
      <SectionTitle>{t('tracking.title')}</SectionTitle>
      <TrackingMap points={points} />
      {tracking.courier ? (
        <Text style={styles.eta}>
          {t('tracking.eta', { minutes: etaMinutes(tracking.courier, tracking.station), station: tracking.station.name })}
        </Text>
      ) : (
        tracking.status === 'in_transit' && <Text style={styles.muted}>{t('tracking.no_courier')}</Text>
      )}
      {tracking.waypoints.map((w, i) => (
        <View key={i} style={styles.row}>
          <Text style={[styles.text, styles.grow]}>{w.label}</Text>
          <Text style={styles.muted}>{formatTime(w.at)}</Text>
        </View>
      ))}
    </Card>
  );
}

/** TRK-6: the compartment temperature once the parcel is stored. */
export function lockerTemperatureText(t: ReturnType<typeof useT>, tracking: OrderTracking): string | null {
  const c = tracking.compartment;
  if (!c || c.temperature_c === null) return null;
  const temp = `${c.temperature_c.toLocaleString(getLanguage() === 'id' ? 'id-ID' : 'en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} °C`;
  return t('tracking.locker_temp', { number: c.number, temp });
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  text: { color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
  eta: { color: theme.colors.navy, fontWeight: '700' },
});
