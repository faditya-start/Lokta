import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { PaymentMethod } from '../../api/types';
import { useT } from '../../i18n';
import { formatRupiah } from '../../lib/format';
import { theme } from '../../theme';

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  lokta_credit: 'LOKTA Credit',
  dana: 'Dana',
  gopay: 'GoPay',
  shopeepay: 'ShopeePay',
};

type Props = { value: PaymentMethod; onChange: (m: PaymentMethod) => void; balance?: number };

export function PaymentMethodPicker({ value, onChange, balance }: Props) {
  const t = useT();
  return (
    <View style={styles.list}>
      <Text style={styles.title}>{t('pay.methods')}</Text>
      {(Object.keys(METHOD_LABEL) as PaymentMethod[]).map((m) => (
        <Pressable
          key={m}
          accessibilityRole="button"
          accessibilityLabel={METHOD_LABEL[m]}
          accessibilityState={{ selected: value === m }}
          onPress={() => onChange(m)}
          style={[styles.item, value === m && styles.itemActive]}
        >
          <View style={styles.grow}>
            <Text style={styles.label}>{METHOD_LABEL[m]}</Text>
            {m === 'lokta_credit' && balance !== undefined && (
              <Text style={styles.muted}>{t('pay.active_balance', { amount: formatRupiah(balance) })}</Text>
            )}
          </View>
          <View style={[styles.radio, value === m && styles.radioOn]} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 8 },
  title: { fontWeight: '700', color: theme.colors.text },
  item: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.white, borderRadius: 12, padding: 14, borderWidth: 1.5, borderColor: theme.colors.card },
  itemActive: { borderColor: theme.colors.navy },
  grow: { flex: 1 },
  label: { fontWeight: '600', color: theme.colors.text },
  muted: { color: theme.colors.warning, fontSize: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: theme.colors.border },
  radioOn: { borderColor: theme.colors.navy, backgroundColor: theme.colors.navy },
});
