import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Screen } from '../../components/Screen';
import { qrCache } from '../../features/access/qrCache';
import { getLanguage, useT } from '../../i18n';
import { formatDateTime } from '../../lib/format';
import { theme } from '../../theme';

/**
 * A saved QR shown straight from the device, without the network or a session. Reached from
 * the login screen when the session could not be restored offline (e.g. at the locker with
 * no signal). Logging out clears these, so they only ever belong to this device's last user.
 */
export default function SavedQr() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const entry = useQuery({
    queryKey: ['savedQr', id],
    queryFn: async () => (await qrCache.list()).find((q) => q.orderId === id) ?? null,
    networkMode: 'always',
    staleTime: 0,
  });
  const q = entry.data;

  return (
    <Screen title={t('qr.title')}>
      {q ? (
        <>
          <Text style={styles.title}>{t('qr.ready')}</Text>
          <Text style={styles.muted}>{t('qr.instructions')}</Text>
          <View style={styles.qrBox}>
            <QRCode value={q.token.qr} size={240} testID="access-qr" />
          </View>
          <Text style={styles.cache}>{t('qr.from_cache')}</Text>
          <Text style={styles.muted}>{t('qr.valid_until', { time: formatDateTime(q.token.expires_at, getLanguage()) })}</Text>
          <Card>
            <Text style={styles.text}>{q.stationName}</Text>
            {q.compartmentNumber !== null && <Text style={styles.text}>{t('saved.locker', { n: q.compartmentNumber })}</Text>}
            <Text style={styles.muted}>{q.code}</Text>
          </Card>
        </>
      ) : (
        entry.isSuccess && <Text style={styles.muted}>{t('saved.missing')}</Text>
      )}
      <Button title={t('common.back')} variant="outline" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center', color: theme.colors.text },
  muted: { color: theme.colors.muted, textAlign: 'center' },
  text: { color: theme.colors.text },
  qrBox: { alignSelf: 'center', backgroundColor: theme.colors.white, padding: 16, borderRadius: theme.radius.card },
  cache: { textAlign: 'center', color: theme.colors.warning, fontSize: 12 },
});
