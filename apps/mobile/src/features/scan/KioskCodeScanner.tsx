import { parseLoktaQr } from '@lokta/shared';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useRef, useState, type ReactNode } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { TextField } from '../../components/TextField';
import { useT } from '../../i18n';
import { theme } from '../../theme';

/** Haptic feedback is a nicety: never let it throw (unsupported devices, web). */
export function buzz(fn: () => Promise<void> | void) {
  try {
    void Promise.resolve(fn()).catch(() => {});
  } catch {
    // ignore
  }
}

/** The camera reports the same QR many times per second; act on each value at most this often. */
export const SCAN_REPEAT_MS = 3000;

type Props = {
  /** A kiosk QR was scanned, or a manual code was entered for `manualStationId`. */
  onStationCode: (stationId: string, code: string) => void;
  onAccessQr?: () => void;
  onUnknown?: () => void;
  /** Which station a typed code belongs to; null disables the manual button. */
  manualStationId?: string | null;
  busy?: boolean;
  /** Manual button label; defaults to "Buka loker". */
  manualLabel?: string;
  /** Rendered between the camera and the manual code field (e.g. a station picker). */
  children?: ReactNode;
};

/** Camera (with torch and camera-permission handling) plus the manual kiosk code fallback. */
export function KioskCodeScanner({ onStationCode, onAccessQr, onUnknown, manualStationId = null, busy = false, manualLabel, children }: Props) {
  const t = useT();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [manual, setManual] = useState('');
  const lastScan = useRef<{ data: string; at: number } | null>(null);

  function onScanned(data: string) {
    const now = Date.now();
    if (lastScan.current && lastScan.current.data === data && now - lastScan.current.at < SCAN_REPEAT_MS) return;
    lastScan.current = { data, at: now };
    buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
    const qr = parseLoktaQr(data);
    if (qr.kind === 'station') onStationCode(qr.stationId, qr.nonce);
    else if (qr.kind === 'access') onAccessQr?.();
    else onUnknown?.();
  }

  function submitManual() {
    const code = manual.trim().toUpperCase();
    if (!code || !manualStationId) return;
    onStationCode(manualStationId, code);
  }

  return (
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

      {children}
      <TextField label={t('scan.manual')} value={manual} onChangeText={setManual} autoCapitalize="characters" maxLength={6} placeholder="ABC234" />
      <Button title={manualLabel ?? t('scan.open')} busy={busy} disabled={manual.trim().length !== 6 || !manualStationId} onPress={submitManual} />
    </>
  );
}

const styles = StyleSheet.create({
  text: { color: theme.colors.text },
  cameraBox: { gap: 8 },
  camera: { height: 300, borderRadius: theme.radius.card, overflow: 'hidden' },
  aim: { textAlign: 'center', color: theme.colors.muted },
});
