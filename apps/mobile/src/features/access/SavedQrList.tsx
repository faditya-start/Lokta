import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SectionTitle } from '../../components/Card';
import { useT } from '../../i18n';
import { theme } from '../../theme';
import { qrCache } from './qrCache';

type Props = { onOpen: (orderId: string) => void };

/**
 * QRs saved on this device, listed straight from the device cache — no network needed.
 * Shown wherever the order list cannot load (no signal) and on the login screen when the
 * session could not be restored offline, so a parcel can always be collected.
 */
export function SavedQrList({ onOpen }: Props) {
  const t = useT();
  const saved = useQuery({ queryKey: ['savedQrs'], queryFn: () => qrCache.list(), networkMode: 'always', staleTime: 0 });
  if (!saved.data || saved.data.length === 0) return null;

  return (
    <View style={styles.wrap}>
      <SectionTitle>{t('saved.title')}</SectionTitle>
      <Text style={styles.muted}>{t('saved.hint')}</Text>
      {saved.data.map((q) => {
        const label = [q.code, q.stationName, q.compartmentNumber !== null ? t('saved.locker', { n: q.compartmentNumber }) : null]
          .filter(Boolean)
          .join(' · ');
        return (
          <Pressable key={q.orderId} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(q.orderId)} style={styles.item}>
            <Text style={styles.code}>{label}</Text>
            <Text style={styles.action}>{t('home.show_qr')} ›</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  muted: { color: theme.colors.muted, fontSize: 13 },
  item: { backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 14, borderWidth: 1.5, borderColor: theme.colors.navy, gap: 4 },
  code: { fontWeight: '700', color: theme.colors.text },
  action: { color: theme.colors.navy, fontWeight: '600' },
});
