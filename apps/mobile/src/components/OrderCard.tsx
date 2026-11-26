import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { OrderSummary } from '../api/types';
import { useT } from '../i18n';
import { theme } from '../theme';
import { Button } from './Button';
import { StatusBadge } from './StatusBadge';

type Props = { order: OrderSummary; onPress?: () => void; onShowQr?: () => void; children?: ReactNode };

/** The info area is the pressable part; action buttons sit beside it (never nested inside — invalid on web). */
export function OrderCard({ order, onPress, onShowQr, children }: Props) {
  const t = useT();
  const title = order.shop_name ?? order.package_ref ?? order.code;
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title} ${order.code}`} onPress={onPress} style={styles.info}>
        <View style={styles.row}>
          <View style={styles.grow}>
            <Text style={styles.title} numberOfLines={1}>{title}</Text>
            <Text style={styles.muted}>{order.code}</Text>
          </View>
          <StatusBadge status={order.status} />
        </View>
        <Text style={styles.muted}>
          {order.compartment
            ? t('home.locker_at', { number: order.compartment.number, station: order.station.name })
            : order.station.name}
        </Text>
      </Pressable>
      {onShowQr && (order.status === 'ready_for_pickup' || order.status === 'overdue') && (
        <Button title={t('home.show_qr')} onPress={onShowQr} />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.colors.card, borderRadius: theme.radius.card, padding: 14, gap: 8 },
  info: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  title: { fontSize: 15, fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
});
