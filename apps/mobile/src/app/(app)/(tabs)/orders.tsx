import { orderTab, type OrderTab } from '@lokta/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Button } from '../../../components/Button';
import { OrderCard } from '../../../components/OrderCard';
import { Screen } from '../../../components/Screen';
import { useT, type TKey } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

const TABS: OrderTab[] = ['all', 'in_transit', 'pick_up', 'completed'];

export default function Orders() {
  const t = useT();
  const router = useRouter();
  const [tab, setTab] = useState<OrderTab>('all');
  const orders = useQuery({ queryKey: ['orders'], queryFn: () => getApi().listOrders() });
  const all = orders.data ?? [];
  const inTab = (x: OrderTab) => (x === 'all' ? all : all.filter((o) => orderTab(o.status) === x));
  const visible = inTab(tab);

  return (
    <Screen title={t('orders.title')}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {TABS.map((x) => {
          const label = t('orders.tab_count', { label: t(`orders.tab_${x}` as TKey), n: inTab(x).length });
          return (
            <Pressable
              key={x}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected: x === tab }}
              onPress={() => setTab(x)}
              style={[styles.tab, x === tab && styles.tabActive]}
            >
              <Text style={[styles.tabText, x === tab && styles.tabTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {orders.isSuccess && visible.length === 0 && <Text style={styles.muted}>{t('orders.empty')}</Text>}
      {visible.map((o) => (
        <OrderCard key={o.id} order={o} onPress={() => router.push(`/order/${o.id}`)} onShowQr={() => router.push(`/qr/${o.id}`)}>
          {o.status === 'pending_payment' && <Button title={t('orders.continue_pay')} onPress={() => router.push(`/pay/${o.id}`)} />}
        </OrderCard>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: { gap: 8 },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy },
  tabActive: { backgroundColor: theme.colors.navy },
  tabText: { color: theme.colors.navy, fontWeight: '600' },
  tabTextActive: { color: theme.colors.white },
  muted: { color: theme.colors.muted },
});
