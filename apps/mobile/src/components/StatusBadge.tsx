import { ORDER_STATUS_LABEL, type OrderStatus } from '@lokta/shared';
import { StyleSheet, Text } from 'react-native';
import { getLanguage, useT } from '../i18n';
import { theme } from '../theme';

const COLORS: Partial<Record<OrderStatus, string>> = {
  pending_payment: theme.colors.warning,
  awaiting_dropoff: theme.colors.navy,
  in_transit: theme.colors.navy,
  ready_for_pickup: theme.colors.success,
  overdue: theme.colors.danger,
  completed: theme.colors.muted,
  picked_up: theme.colors.muted,
  expired: theme.colors.muted,
  cancelled: theme.colors.muted,
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  useT();
  return (
    <Text style={[styles.badge, { backgroundColor: COLORS[status] ?? theme.colors.navy }]}>
      {ORDER_STATUS_LABEL[status][getLanguage()]}
    </Text>
  );
}

const styles = StyleSheet.create({
  badge: { color: theme.colors.white, fontSize: 12, fontWeight: '700', paddingHorizontal: 10, paddingVertical: 4, borderRadius: theme.radius.pill, overflow: 'hidden' },
});
