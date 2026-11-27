import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

export default function AdminStations() {
  const t = useT();
  const router = useRouter();
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => getApi().adminStations() });

  return (
    <Screen title={t('tabs.stations')}>
      <ErrorText message={stations.error ? errorMessage(stations.error) : null} />
      {(stations.data ?? []).map((s) => {
        const line = t('admin.station_line', {
          status: s.is_online ? t('admin.online_status') : t('admin.offline_status'),
          occupied: s.occupied,
          total: s.compartments_total - s.maintenance,
          battery: s.battery_pct === null ? '—' : `${s.battery_pct}%`,
        });
        return (
          <Pressable
            key={s.id}
            accessibilityRole="button"
            accessibilityLabel={`${s.name}, ${line}`}
            onPress={() => router.push({ pathname: '/admin-station/[id]', params: { id: s.id } })}
            style={styles.card}
          >
            <View style={styles.row}>
              <View style={[styles.dot, { backgroundColor: s.is_online ? theme.colors.success : theme.colors.danger }]} />
              <Text style={styles.name}>{s.name}</Text>
              {s.open_anomalies > 0 && <Text style={styles.badge}>{s.open_anomalies}</Text>}
            </View>
            <Text style={styles.muted}>{line}</Text>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  name: { flex: 1, fontWeight: '700', color: theme.colors.text, fontSize: 15 },
  badge: { color: theme.colors.white, backgroundColor: theme.colors.danger, borderRadius: theme.radius.pill, paddingHorizontal: 8, fontWeight: '700', overflow: 'hidden' },
  muted: { color: theme.colors.muted, fontSize: 13 },
});
