import { Ionicons } from '@expo/vector-icons';
import { orderTab, rankStations } from '@lokta/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card, SectionTitle } from '../../../components/Card';
import { OrderCard } from '../../../components/OrderCard';
import { Screen } from '../../../components/Screen';
import { SavedQrList } from '../../../features/access/SavedQrList';
import { DEFAULT_LOCATION } from '../../../features/stations/location';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatDistance, formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

export default function Home() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api.getProfile() });
  const balance = useQuery({ queryKey: ['balance'], queryFn: () => api.getBalance() });
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => api.listOrders() });
  const stations = useQuery({ queryKey: ['stations', 'S'], queryFn: () => api.stationOptions('S') });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: () => api.listNotifications() });

  // parcels ready to collect first: that is what the customer needs to act on
  const active = (orders.data ?? [])
    .filter((o) => {
      const tab = orderTab(o.status);
      return tab === 'in_transit' || tab === 'pick_up';
    })
    .sort((a, b) => Number(orderTab(b.status) === 'pick_up') - Number(orderTab(a.status) === 'pick_up'))
    .slice(0, 3);
  const best = stations.data ? rankStations(DEFAULT_LOCATION, stations.data)[0] : undefined;
  const bestStation = best && stations.data?.find((s) => s.stationId === best.stationId);
  const unread = (notifications.data ?? []).filter((n) => !n.read_at).length;

  return (
    <Screen>
      <View style={styles.top}>
        <Text style={styles.greeting}>{t('home.greeting', { name: profile.data?.full_name ?? '' })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t('home.notifications')} onPress={() => router.push('/notifications')}>
          <Ionicons name="notifications-outline" size={26} color={theme.colors.navy} />
          {unread > 0 && <Text style={styles.badge}>{unread}</Text>}
        </Pressable>
      </View>

      <Card tone="navy">
        <Text style={styles.balanceLabel}>{t('home.balance')}</Text>
        <Text style={styles.balance}>{balance.data === undefined ? '…' : formatRupiah(balance.data)}</Text>
      </Card>

      {orders.isError && <SavedQrList onOpen={(orderId) => router.push(`/qr/${orderId}`)} />}

      <SectionTitle>{t('home.active_parcels')}</SectionTitle>
      {orders.isSuccess && active.length === 0 && <Text style={styles.muted}>{t('home.no_active')}</Text>}
      {active.map((o) => (
        <OrderCard key={o.id} order={o} onPress={() => router.push(`/order/${o.id}`)} onShowQr={() => router.push(`/qr/${o.id}`)} />
      ))}

      {bestStation && best && (
        <>
          <SectionTitle>{t('home.recommended')}</SectionTitle>
          <Pressable accessibilityRole="button" onPress={() => router.push(`/station/${bestStation.stationId}`)}>
            <Card tone="white">
              <Text style={styles.stationName}>{bestStation.name}</Text>
              <Text style={styles.muted}>
                {formatDistance(best.distanceKm)} · {bestStation.availableOfSize}/{bestStation.totalOfSize}
              </Text>
            </Card>
          </Pressable>
        </>
      )}
      {stations.isSuccess && !bestStation && (
        <>
          <SectionTitle>{t('home.recommended')}</SectionTitle>
          <Text style={styles.muted}>{t('home.no_recommendation')}</Text>
        </>
      )}

      <Button title={t('home.send')} onPress={() => router.push('/maps')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greeting: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  badge: {
    position: 'absolute', top: -6, right: -8, minWidth: 18, textAlign: 'center', fontSize: 11, fontWeight: '700',
    color: theme.colors.white, backgroundColor: theme.colors.danger, borderRadius: 9, overflow: 'hidden', paddingHorizontal: 4,
  },
  balanceLabel: { color: theme.colors.card, fontSize: 13 },
  balance: { color: theme.colors.white, fontSize: 28, fontWeight: '800' },
  muted: { color: theme.colors.muted },
  stationName: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
});
