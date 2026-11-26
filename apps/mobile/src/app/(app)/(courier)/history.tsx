import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { StatusBadge } from '../../../components/StatusBadge';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatDateTime } from '../../../lib/format';
import { theme } from '../../../theme';

export default function History() {
  const t = useT();
  const history = useQuery({ queryKey: ['courierHistory'], queryFn: () => getApi().courierHistory() });

  return (
    <Screen title={t('tabs.history')}>
      <ErrorText message={history.error ? errorMessage(history.error) : null} />
      {history.isSuccess && history.data.length === 0 && <Text style={styles.muted}>{t('courier.history_empty')}</Text>}
      {(history.data ?? []).map((o) => (
        <Card key={o.id} tone="white">
          <View style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.code}>{o.code}</Text>
              <Text style={styles.muted}>
                {o.compartment ? t('home.locker_at', { number: o.compartment.number, station: o.station.name }) : o.station.name}
              </Text>
              {o.ready_at && <Text style={styles.muted}>{t('courier.dropped_at', { time: formatDateTime(o.ready_at, getLanguage()) })}</Text>}
            </View>
            <StatusBadge status={o.status} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, gap: 2 },
  code: { fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
});
