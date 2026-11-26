import { accessErrorCopy, parseLoktaQr } from '@lokta/shared';
import { useQuery } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { errorCode, errorMessage } from '../../../api/errors';
import type { UnlockResult } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { OrderCard } from '../../../components/OrderCard';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { SavedQrList } from '../../../features/access/SavedQrList';
import { useUnlockStatus } from '../../../features/scan/useUnlockStatus';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

/** Haptic feedback is a nicety: never let it throw (unsupported devices, web). */
function buzz(fn: () => Promise<void> | void) {
  try {
    void Promise.resolve(fn()).catch(() => {});
  } catch {
    // ignore
  }
}

/** The camera reports the same QR many times per second; act on each value at most this often. */
export const SCAN_REPEAT_MS = 3000;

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
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const [pickedStation, setPickedStation] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const lastScan = useRef<{ data: string; at: number } | null>(null);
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

  function onScanned(data: string) {
    const now = Date.now();
    if (lastScan.current && lastScan.current.data === data && now - lastScan.current.at < SCAN_REPEAT_MS) return;
    lastScan.current = { data, at: now };
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    const qr = parseLoktaQr(data);
    if (qr.kind === 'station') void unlockAt(qr.stationId, qr.nonce);
    else if (qr.kind === 'access') setOutcome({ kind: 'message', text: t('scan.access_qr'), error: false });
    else setOutcome({ kind: 'message', text: t('scan.unknown_qr'), error: true });
  }

  function submitManual() {
    const code = manual.trim().toUpperCase();
    if (!code || !stationForManual) return;
    void unlockAt(stationForManual, code);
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
          <Text style={styles.overdueTitle}>{accessErrorCopy.overdue_fee_unpaid.title}</Text>
          <Text style={styles.text}>{accessErrorCopy.overdue_fee_unpaid.hint}</Text>
          {outcome.orderId && <Button title={t('order.pay_storage')} variant="danger" onPress={() => router.push(`/overdue/${outcome.orderId}`)} />}
        </Card>
      )}

      {mode === 'scan' && outcome.kind === 'message' && (outcome.error ? <ErrorText message={outcome.text} /> : <Text style={styles.info}>{outcome.text}</Text>)}

      {mode === 'scan' && outcome.kind !== 'open' && outcome.kind !== 'choose' && (
        <>
          {permission?.granted ? (
            <View style={styles.cameraBox}>
              <CameraView
                style={styles.camera}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={busy ? undefined : (e) => onScanned(e.data)}
              />
              <Text style={styles.aim}>{t('scan.aim')}</Text>
              <Button title={torch ? t('scan.torch_off') : t('scan.torch_on')} variant="outline" onPress={() => setTorch((x) => !x)} />
            </View>
          ) : permission ? (
            <Card tone="white">
              <Text style={styles.text}>{t('scan.camera_denied')}</Text>
              {permission.canAskAgain && <Button title={t('scan.allow_camera')} onPress={() => void requestPermission()} />}
              <Button title={t('scan.open_settings')} variant="outline" onPress={() => void Linking.openSettings()} />
            </Card>
          ) : null}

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
          <TextField label={t('scan.manual')} value={manual} onChangeText={setManual} autoCapitalize="characters" maxLength={6} placeholder="ABC234" />
          <Button title={t('scan.open')} busy={busy} disabled={manual.trim().length !== 6 || !stationForManual} onPress={submitManual} />
        </>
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
  cameraBox: { gap: 8 },
  camera: { height: 300, borderRadius: theme.radius.card, overflow: 'hidden' },
  aim: { textAlign: 'center', color: theme.colors.muted },
  chips: { gap: 6 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy },
  chipActive: { backgroundColor: theme.colors.navy },
  chipText: { color: theme.colors.navy },
  chipTextActive: { color: theme.colors.white },
});
