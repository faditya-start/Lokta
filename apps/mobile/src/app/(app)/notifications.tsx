import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { AppNotification } from '../../api/types';
import { Screen } from '../../components/Screen';
import { groupByDay, relativeTime } from '../../features/notifications/group';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { theme } from '../../theme';

type IconName = keyof typeof Ionicons.glyphMap;
const LOOK: Record<string, { icon: IconName; color: string }> = {
  promo: { icon: 'pricetag-outline', color: '#7C3AED' },
  ready_for_pickup: { icon: 'cube-outline', color: '#D97706' },
  payment_success: { icon: 'checkmark-circle-outline', color: theme.colors.success },
  overdue_paid: { icon: 'qr-code-outline', color: theme.colors.success },
  storage_overdue: { icon: 'alert-circle-outline', color: theme.colors.danger },
};
const DEFAULT_LOOK = { icon: 'notifications-outline' as IconName, color: theme.colors.navy };

export default function Notifications() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: ['notifications'], queryFn: () => api.listNotifications() });
  const now = new Date();

  async function open(n: AppNotification) {
    if (!n.read_at) {
      await api.markNotificationRead(n.id).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    }
    const orderId = typeof n.data.order_id === 'string' ? n.data.order_id : null;
    if (!orderId) return;
    router.push(n.type === 'ready_for_pickup' || n.type === 'overdue_paid' ? `/qr/${orderId}` : `/order/${orderId}`);
  }

  const groups = groupByDay(list.data ?? [], now);

  return (
    <Screen title={t('notif.title')}>
      {list.isSuccess && groups.length === 0 && <Text style={styles.muted}>{t('notif.empty')}</Text>}
      {groups.map((g) => (
        <View key={g.title} style={styles.group}>
          <Text style={styles.groupTitle}>{g.title}</Text>
          {g.items.map((n) => {
            const look = LOOK[n.type] ?? DEFAULT_LOOK;
            return (
              <Pressable
                key={n.id}
                accessibilityRole="button"
                accessibilityLabel={`${n.title}. ${n.body ?? ''}`}
                onPress={() => void open(n)}
                style={[styles.item, !n.read_at && styles.unread]}
              >
                <View style={[styles.icon, { backgroundColor: `${look.color}22` }]}>
                  <Ionicons name={look.icon} size={22} color={look.color} />
                </View>
                <View style={styles.grow}>
                  <Text style={styles.title}>{n.title}</Text>
                  {n.body && <Text style={styles.body}>{n.body}</Text>}
                  <Text style={styles.muted}>{relativeTime(n.created_at, now)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  groupTitle: { fontWeight: '700', color: theme.colors.text },
  item: { flexDirection: 'row', gap: 12, backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 12, borderWidth: 1, borderColor: theme.colors.card },
  unread: { backgroundColor: theme.colors.card },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 2 },
  title: { fontWeight: '700', color: theme.colors.text },
  body: { color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 12 },
});
