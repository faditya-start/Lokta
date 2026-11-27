import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Button } from '../../../components/Button';
import { Card, SectionTitle } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { StatusBadge } from '../../../components/StatusBadge';
import { lockerTemperatureText, TrackingCard } from '../../../features/tracking/TrackingCard';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatDateTime, formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

export default function OrderDetail() {
  const t = useT();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const api = getApi();
  const order = useQuery({ queryKey: ['order', id], queryFn: () => api.getOrder(id) });
  const events = useQuery({ queryKey: ['orderEvents', id], queryFn: () => api.orderEvents(id) });
  const o = order.data;
  const traveling = o?.status === 'awaiting_dropoff' || o?.status === 'in_transit';
  const stored = o?.status === 'ready_for_pickup' || o?.status === 'overdue';
  const tracking = useQuery({
    queryKey: ['tracking', id],
    queryFn: () => api.orderTracking(id),
    enabled: traveling || stored,
    // the courier's position is not pushed to the customer: poll while it moves
    refetchInterval: o?.status === 'in_transit' ? 15_000 : false,
  });
  const lang = getLanguage();

  return (
    <Screen title={t('order.title')}>
      <ErrorText message={order.error ? errorMessage(order.error) : null} />
      {o && (
        <>
          <Card>
            <View style={styles.row}>
              <View style={styles.grow}>
                <Text style={styles.title}>{o.shop_name ?? o.package_ref ?? o.code}</Text>
                <Text style={styles.muted}>{o.code}</Text>
              </View>
              <StatusBadge status={o.status} />
            </View>
            <Text style={styles.text}>
              {t('order.locker')}: {o.compartment ? t('order.locker_value', { number: o.compartment.number, station: o.station.name }) : o.station.name}
            </Text>
          </Card>

          {o.items.length > 0 && (
            <Card tone="white">
              <SectionTitle>{t('order.products')}</SectionTitle>
              {o.items.map((item, i) => (
                <View key={i} style={styles.row}>
                  <Text style={[styles.text, styles.grow]}>{item.name}</Text>
                  <Text style={styles.muted}>x{item.qty}</Text>
                  <Text style={styles.text}>{formatRupiah(item.price)}</Text>
                </View>
              ))}
            </Card>
          )}

          <Card tone="white">
            <View style={styles.row}>
              <Text style={[styles.text, styles.grow]}>{t('order.total')}</Text>
              <Text style={styles.bold}>{formatRupiah(o.total)}</Text>
            </View>
            <View style={styles.row}>
              <Text style={[styles.text, styles.grow]}>{t('order.method')}</Text>
              <Text style={styles.text}>{t('common.station_pickup')}</Text>
            </View>
          </Card>

          {(o.status === 'ready_for_pickup') && <Button title={t('home.show_qr')} onPress={() => router.push(`/qr/${o.id}`)} />}
          {o.status === 'overdue' && <Button title={t('order.pay_storage')} variant="danger" onPress={() => router.push(`/overdue/${o.id}`)} />}
          {o.status === 'pending_payment' && <Button title={t('orders.continue_pay')} onPress={() => router.push(`/pay/${o.id}`)} />}
          {(o.status === 'awaiting_dropoff' || o.status === 'in_transit') && <Text style={styles.info}>{t('order.waiting_courier')}</Text>}

          {tracking.error && <ErrorText message={errorMessage(tracking.error)} />}
          {tracking.data && traveling && <TrackingCard tracking={tracking.data} />}
          {tracking.data && lockerTemperatureText(t, tracking.data) && (
            <Text style={styles.info}>{lockerTemperatureText(t, tracking.data)}</Text>
          )}

          <SectionTitle>{t('order.history')}</SectionTitle>
          {[...(events.data ?? [])].reverse().map((e, i) => (
            <View key={e.id} style={styles.event}>
              <View style={[styles.dot, i === 0 && styles.dotActive]} />
              <View style={styles.grow}>
                <Text style={styles.eventTitle}>{e.description ?? e.status}</Text>
                {e.location && <Text style={styles.text}>{e.location}</Text>}
                <Text style={styles.muted}>{formatDateTime(e.created_at, lang)}</Text>
              </View>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  text: { color: theme.colors.text },
  bold: { color: theme.colors.text, fontWeight: '800' },
  muted: { color: theme.colors.muted, fontSize: 13 },
  info: { color: theme.colors.navy, textAlign: 'center' },
  event: { flexDirection: 'row', gap: 12 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: theme.colors.border, marginTop: 4 },
  dotActive: { backgroundColor: theme.colors.navy },
  eventTitle: { fontWeight: '600', color: theme.colors.text },
});
