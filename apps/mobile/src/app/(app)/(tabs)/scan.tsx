import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorCode, errorMessage } from '../../../api/errors';
import type { UnlockResult } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { OrderCard } from '../../../components/OrderCard';
import { Screen } from '../../../components/Screen';
import { SavedQrList } from '../../../features/access/SavedQrList';
import { buzz, KioskCodeScanner } from '../../../features/scan/KioskCodeScanner';
import { useUnlockStatus } from '../../../features/scan/useUnlockStatus';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

type Mode = 'my_qr' | 'scan';
type Choice = Extract<UnlockResult, { status: 'choose_order' }>['orders'];
type Outcome =
  | { kind: 'idle' }
  | { kind: 'choose'; stationId: string; code: string; orders: Choice }
  | { kind: 'open'; orderId: string; number: number }
  | { kind: 'overdue'; orderId: string | null }
  | { kind: 'message'; text: string; error: boolean };

export default function Scan() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const [mode, setMode] = useState<Mode>('my_qr');
  const [pickedStation, setPickedStation] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api.listOrders() });
  const unlock = useUnlockStatus(outcome.kind === 'open' ? outcome.orderId : null);

  const ready = (orders.data ?? []).filter((o) => o.status === 'ready_for_pickup' || o.status === 'overdue');
  const stations = useMemo(() => [...new Map(ready.map((o) => [o.station.id, o.station])).values()], [ready]);
  const stationForManual = stations.length === 1 ? stations[0]!.id : pickedStation;

  async function unlockAt(stationId: string, code: string, orderId?: string) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await api.requestUnlock(stationId, code, orderId);
      if (result.status === 'choose_order') setOutcome({ kind: 'choose', stationId, code, orders: result.orders });
      else {
        buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
        setOutcome({ kind: 'open', orderId: result.order_id, number: result.compartment_number });
      }
    } catch (e) {
      if (errorCode(e) === 'overdue_fee_unpaid') {
        const atStation = ready.filter((o) => o.station.id === stationId);
        setOutcome({ kind: 'overdue', orderId: orderId ?? (atStation.length === 1 ? atStation[0]!.id : null) });
      } else setOutcome({ kind: 'message', text: errorMessage(e), error: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t('scan.title')}>
      <View style={styles.segment}>
        {(['my_qr', 'scan'] as const).map((m) => (
          <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: m === mode }} onPress={() => setMode(m)} style={[styles.segmentItem, m === mode && styles.segmentActive]}>
            <Text style={[styles.segmentText, m === mode && styles.segmentTextActive]}>{m === 'my_qr' ? t('scan.my_qr') : t('scan.scan_locker')}</Text>
          </Pressable>
        ))}
      </View>

      {mode === 'my_qr' && (
        <>
          {orders.isError && <SavedQrList onOpen={(orderId) => router.push(`/qr/${orderId}`)} />}
          {orders.isSuccess && ready.length === 0 && <Text style={styles.muted}>{t('scan.no_ready')}</Text>}
          {ready.map((o) => (
            <OrderCard key={o.id} order={o} onPress={() => router.push(`/order/${o.id}`)} onShowQr={() => router.push(`/qr/${o.id}`)} />
          ))}
        </>
      )}

      {mode === 'scan' && outcome.kind === 'open' && (
        <Card tone="white" style={styles.center}>
          <Text style={styles.opened}>{unlock.status === 'done' ? t('scan.done') : t('scan.opened', { number: outcome.number })}</Text>
          {unlock.status === 'open' && <Text style={styles.text}>{t('scan.take_and_close')}</Text>}
          {unlock.slow && <Text style={styles.warning}>{t('scan.slow')}</Text>}
          <Button title={t('scan.again')} variant="outline" onPress={() => setOutcome({ kind: 'idle' })} />
        </Card>
      )}

      {mode === 'scan' && outcome.kind === 'choose' && (
        <Card tone="white">
          <Text style={styles.bold}>{t('scan.choose_order')}</Text>
          {outcome.orders.map((o) => (
            <Button key={o.id} title={t('scan.order_option', { code: o.code, number: o.compartment_number })} variant="outline" busy={busy} onPress={() => void unlockAt(outcome.stationId, outcome.code, o.id)} />
          ))}
        </Card>
      )}

      {mode === 'scan' && outcome.kind === 'overdue' && (
        <Card tone="white" style={styles.overdue}>
          <Text style={styles.overdueTitle}>{t('access.overdue_fee_unpaid')}</Text>
          <Text style={styles.text}>{t('access.overdue_hint')}</Text>
          {outcome.orderId && <Button title={t('order.pay_storage')} variant="danger" onPress={() => router.push(`/overdue/${outcome.orderId}`)} />}
        </Card>
      )}

      {mode === 'scan' && outcome.kind === 'message' && (outcome.error ? <ErrorText message={outcome.text} /> : <Text style={styles.info}>{outcome.text}</Text>)}

      {mode === 'scan' && outcome.kind !== 'open' && outcome.kind !== 'choose' && (
        <KioskCodeScanner
          busy={busy}
          manualStationId={stationForManual}
          onStationCode={(stationId, code) => void unlockAt(stationId, code)}
          onAccessQr={() => setOutcome({ kind: 'message', text: t('scan.access_qr'), error: false })}
          onUnknown={() => setOutcome({ kind: 'message', text: t('scan.unknown_qr'), error: true })}
        >
          {stations.length > 1 && (
            <View style={styles.chips}>
              <Text style={styles.bold}>{t('scan.pick_station')}</Text>
              {stations.map((s) => (
                <Pressable key={s.id} accessibilityRole="button" accessibilityState={{ selected: pickedStation === s.id }} onPress={() => setPickedStation(s.id)} style={[styles.chip, pickedStation === s.id && styles.chipActive]}>
                  <Text style={[styles.chipText, pickedStation === s.id && styles.chipTextActive]}>{s.name}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </KioskCodeScanner>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy, alignItems: 'center' },
  segmentActive: { backgroundColor: theme.colors.navy },
  segmentText: { color: theme.colors.navy, fontWeight: '600' },
  segmentTextActive: { color: theme.colors.white },
  muted: { color: theme.colors.muted },
  text: { color: theme.colors.text },
  bold: { fontWeight: '700', color: theme.colors.text },
  info: { color: theme.colors.navy, textAlign: 'center' },
  warning: { color: theme.colors.warning },
  center: { alignItems: 'stretch' },
  opened: { fontSize: 22, fontWeight: '800', color: theme.colors.success, textAlign: 'center' },
  overdue: { borderColor: theme.colors.danger, borderWidth: 1.5 },
  overdueTitle: { color: theme.colors.danger, fontWeight: '800' },
  chips: { gap: 6 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy },
  chipActive: { backgroundColor: theme.colors.navy },
  chipText: { color: theme.colors.navy },
  chipTextActive: { color: theme.colors.white },
});
