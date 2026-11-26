import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CourierTask, ProblemKind } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { useStationSession, type ParcelStatus } from '../../../features/courier/useStationSession';
import { KioskCodeScanner } from '../../../features/scan/KioskCodeScanner';
import { useT } from '../../../i18n';
import { theme } from '../../../theme';

export default function CourierStation() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useStationSession(id);
  const stationName = session.tasks[0]?.station.name ?? t('tabs.tasks');
  const scanning = !session.code || session.needsRescan;

  return (
    <Screen title={stationName}>
      <ErrorText message={session.loadError ?? session.message} />

      {session.code && (
        <>
          <Text style={styles.progress}>{t('courier.progress', { done: session.done, total: session.total })}</Text>
          {session.total === 0 && !session.loading && <Text style={styles.muted}>{t('courier.no_parcels_here')}</Text>}
          {session.tasks.map((task) => (
            <ParcelRow
              key={task.id}
              task={task}
              number={session.numberOf(task)}
              status={session.statusOf(task.id)}
              note={session.noteOf(task.id)}
              canOpen={!session.needsRescan}
              onOpen={() => void session.open(task.id)}
              onReport={(kind) => void session.report(task.id, kind)}
            />
          ))}
        </>
      )}

      {session.needsRescan && (
        <Card tone="white" style={styles.banner}>
          <Text style={styles.bannerText}>{t('courier.rescan')}</Text>
        </Card>
      )}

      {scanning && (
        <>
          {!session.code && <Text style={styles.muted}>{t('courier.scan_kiosk')}</Text>}
          <KioskCodeScanner manualStationId={id} manualLabel={t('courier.start_session')} onStationCode={session.setCode} />
        </>
      )}
    </Screen>
  );
}

type RowProps = {
  task: CourierTask;
  number: number;
  status: ParcelStatus;
  note: string | null;
  canOpen: boolean;
  onOpen: () => void;
  onReport: (kind: ProblemKind) => void;
};

function ParcelRow({ task, number, status, note, canOpen, onOpen, onReport }: RowProps) {
  const t = useT();
  const [reporting, setReporting] = useState(false);
  const pick = (kind: ProblemKind) => {
    setReporting(false);
    onReport(kind);
  };
  return (
    <Card tone="white">
      <View style={styles.row}>
        <View style={styles.grow}>
          <Text style={styles.code}>{task.code}</Text>
          <Text style={styles.muted}>{t('courier.parcel_line', { size: task.size, number })}</Text>
        </View>
        {status === 'done' && (
          <View style={styles.row}>
            <Text style={styles.done}>✓</Text>
            <Text style={styles.done}>{t('courier.stored')}</Text>
          </View>
        )}
      </View>

      {status === 'open' && <Text style={styles.text}>{t('courier.insert_close')}</Text>}
      {status !== 'done' && (
        <>
          {/* an open row keeps both: the door may be shut without the parcel (e.g. it did not fit) */}
          <Button
            title={t(status === 'open' ? 'courier.reopen_locker' : 'courier.open_locker', { number })}
            variant={status === 'open' ? 'outline' : 'primary'}
            busy={status === 'opening'}
            disabled={!canOpen}
            onPress={onOpen}
          />
          {reporting ? (
            <View style={styles.kinds}>
              <Button title={t('courier.kind_broken')} variant="outline" onPress={() => pick('compartment_broken')} />
              <Button title={t('courier.kind_too_big')} variant="outline" onPress={() => pick('parcel_too_big')} />
            </View>
          ) : (
            <Button title={t('courier.report')} variant="outline" onPress={() => setReporting(true)} />
          )}
        </>
      )}
      {note && <Text style={styles.note}>{note}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  code: { fontWeight: '700', color: theme.colors.text },
  text: { color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
  progress: { fontWeight: '700', color: theme.colors.navy, textAlign: 'center' },
  done: { color: theme.colors.success, fontWeight: '700' },
  note: { color: theme.colors.warning },
  kinds: { gap: 8 },
  banner: { borderColor: theme.colors.warning, borderWidth: 1.5 },
  bannerText: { color: theme.colors.warning, fontWeight: '700' },
});
