import { ANOMALY_TYPE_LABEL } from '@lokta/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={label} style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

export default function AdminOverview() {
  const t = useT();
  const queryClient = useQueryClient();
  const summary = useQuery({ queryKey: ['admin', 'summary'], queryFn: () => getApi().adminSummary() });
  const anomalies = useQuery({ queryKey: ['admin', 'anomalies'], queryFn: () => getApi().adminAnomalies(true) });
  const resolve = useMutation({
    mutationFn: (id: string) => getApi().adminResolveAnomaly(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });
  const lang = getLanguage();
  const s = summary.data;

  return (
    <Screen title={t('tabs.overview')}>
      <ErrorText message={summary.error ? errorMessage(summary.error) : resolve.error ? errorMessage(resolve.error) : null} />
      {s && (
        <View style={styles.grid}>
          <Stat label={t('admin.online')} value={`${s.stations_online}/${s.stations_total}`} />
          <Stat label={t('admin.occupancy')} value={`${Math.round(s.occupancy * 100)}%`} />
          <Stat label={t('admin.active_orders')} value={String(s.active_orders)} />
          <Stat label={t('admin.open_anomalies')} value={String(s.open_anomalies)} />
        </View>
      )}

      <Text accessibilityRole="header" style={styles.section}>{t('admin.attention')}</Text>
      {anomalies.isSuccess && anomalies.data.length === 0 && <Text style={styles.muted}>{t('admin.no_anomalies')}</Text>}
      {(anomalies.data ?? []).map((a) => (
        <Card key={a.id} tone="white">
          <View style={styles.row}>
            <Text style={styles.title}>{t('admin.anomaly_line', { type: ANOMALY_TYPE_LABEL[a.type][lang], station: a.station_name })}</Text>
            {a.severity === 'high' && <Text style={styles.critical}>{t('admin.critical')}</Text>}
          </View>
          {a.note && <Text style={styles.muted}>{a.note}</Text>}
          <Button title={t('admin.resolve')} variant="outline" busy={resolve.isPending && resolve.variables === a.id} onPress={() => resolve.mutate(a.id)} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stat: { flexBasis: '47%', flexGrow: 1, backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 14, gap: 4 },
  statLabel: { color: theme.colors.muted, fontSize: 13 },
  statValue: { color: theme.colors.navy, fontSize: 24, fontWeight: '800' },
  section: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontWeight: '700', color: theme.colors.text },
  critical: { color: theme.colors.white, backgroundColor: theme.colors.danger, borderRadius: theme.radius.pill, paddingHorizontal: 8, paddingVertical: 2, fontSize: 12, fontWeight: '700', overflow: 'hidden' },
  muted: { color: theme.colors.muted, fontSize: 13 },
});
