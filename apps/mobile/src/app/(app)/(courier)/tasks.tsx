import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import type { CourierTask } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { StatusBadge } from '../../../components/StatusBadge';
import { directionsUrl, groupTasksByStation, sizeSummary } from '../../../features/courier/groupTasks';
import { useLocationStatus } from '../../../features/courier/useLocationReporting';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

export default function Tasks() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const tasks = useQuery({ queryKey: ['courierTasks'], queryFn: () => getApi().courierTasks() });
  const pickup = useMutation({
    mutationFn: (orderId: string) => getApi().courierPickup(orderId),
    // reload either way: on order_taken the parcel leaves this list
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['courierTasks'] }),
  });

  const groups = groupTasksByStation(tasks.data ?? []);

  return (
    <Screen title={t('tabs.tasks')}>
      <LocationNote />
      <ErrorText message={tasks.error ? errorMessage(tasks.error) : pickup.error ? errorMessage(pickup.error) : null} />
      {tasks.isSuccess && groups.length === 0 && <Text style={styles.muted}>{t('courier.empty')}</Text>}
      {groups.map((g) => (
        <Card key={g.station.id} tone="white">
          <View style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.title}>{g.station.name}</Text>
              <Text style={styles.muted}>
                {t('courier.parcels', { n: g.tasks.length })} · {sizeSummary(g.sizes)}
              </Text>
            </View>
          </View>
          <Button title={t('courier.navigate')} variant="outline" onPress={() => void Linking.openURL(directionsUrl(g.station))} />
          <Button title={t('courier.start_station')} onPress={() => router.push({ pathname: '/courier-station/[id]', params: { id: g.station.id } })} />
          {g.tasks.map((task) => (
            <TaskRow key={task.id} task={task} busy={pickup.isPending && pickup.variables === task.id} onPickup={() => pickup.mutate(task.id)} />
          ))}
        </Card>
      ))}
    </Screen>
  );
}

function TaskRow({ task, busy, onPickup }: { task: CourierTask; busy: boolean; onPickup: () => void }) {
  const t = useT();
  return (
    <View style={styles.task}>
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={styles.code}>{task.code}</Text>
          {task.package_ref && <Text style={styles.muted}>{task.package_ref}</Text>}
          <Text style={styles.muted}>{t('courier.parcel_line', { size: task.size, number: task.compartment?.number ?? '-' })}</Text>
        </View>
        <StatusBadge status={task.status} />
      </View>
      {task.status === 'awaiting_dropoff' && <Button title={t('courier.picked_up')} onPress={onPickup} busy={busy} />}
      {task.status === 'in_transit' && task.courier_id === null && (
        <Button title={t('courier.take_over')} variant="outline" onPress={onPickup} busy={busy} />
      )}
    </View>
  );
}

function LocationNote() {
  const t = useT();
  const { status, requestPermission } = useLocationStatus();
  if (status === 'off') return null;
  if (status === 'sharing') return <Text style={styles.locationOk}>{t('courier.location_sharing')}</Text>;
  return (
    <View style={styles.locationWarn}>
      <Text style={styles.locationWarnText}>
        {status === 'denied' ? t('courier.location_denied') : status === 'blocked' ? t('courier.location_blocked') : t('courier.location_unavailable')}
      </Text>
      {status === 'denied' && <Button title={t('courier.location_allow')} variant="outline" onPress={() => void requestPermission()} />}
      {/* the system will not prompt again: asking would be a dead button */}
      {status === 'blocked' && <Button title={t('courier.location_settings')} variant="outline" onPress={() => void Linking.openSettings()} />}
    </View>
  );
}

const styles = StyleSheet.create({
  locationOk: { color: theme.colors.success, fontWeight: '600' },
  locationWarn: { gap: 8 },
  locationWarnText: { color: theme.colors.warning, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  code: { fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
  task: { gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.muted },
});
