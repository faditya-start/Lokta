import { COMPARTMENT_SIZES, SIZE_INFO, type CompartmentSize } from '@lokta/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import type { Quote } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { getLanguage, useT, type TKey } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

type Pickup = 'any' | 'today' | 'tomorrow';

function pickupWindow(p: Pickup): [string, string] | undefined {
  if (p === 'any') return undefined;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (p === 'tomorrow') start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return [start.toISOString(), end.toISOString()];
}

export default function SendPackage() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const params = useLocalSearchParams<{ stationId: string; size?: string; ref?: string }>();
  const [size, setSize] = useState<CompartmentSize>(
    (COMPARTMENT_SIZES as readonly string[]).includes(params.size ?? '') ? (params.size as CompartmentSize) : 'S',
  );
  const [packageRef, setPackageRef] = useState(params.ref ?? '');
  const [pickup, setPickup] = useState<Pickup>('any');
  const [promoInput, setPromoInput] = useState('');
  const [promo, setPromo] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const quote = useQuery({ queryKey: ['quote', size, promo ?? ''], queryFn: () => api.quote(size, promo) });
  const create = useMutation({
    mutationFn: () => api.createOrder({ stationId: params.stationId, size, packageRef: packageRef.trim(), pickupWindow: pickupWindow(pickup), promo }),
    onSuccess: (order) => router.replace(`/pay/${order.id}`),
  });

  function submit() {
    if (!packageRef.trim()) return setFormError(t('send.need_ref'));
    setFormError(null);
    create.mutate();
  }

  const lang = getLanguage();
  const q: Quote | undefined = quote.data;

  return (
    <Screen title={t('send.title')}>
      <TextField label={t('send.package_ref')} value={packageRef} onChangeText={setPackageRef} autoCapitalize="characters" placeholder="#123456LKT" />

      <Text style={styles.section}>{t('send.size')}</Text>
      {COMPARTMENT_SIZES.map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityState={{ selected: s === size }}
          onPress={() => setSize(s)}
          style={[styles.option, s === size && styles.optionActive]}
        >
          <Text style={styles.optionTitle}>{SIZE_INFO[s].label[lang]}</Text>
          <Text style={styles.muted}>{SIZE_INFO[s].dimsCm.join(' × ')} cm · {SIZE_INFO[s].examples[lang]}</Text>
        </Pressable>
      ))}

      <Text style={styles.section}>{t('send.pickup')}</Text>
      <View style={styles.chips}>
        {(['any', 'today', 'tomorrow'] as const).map((p) => (
          <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: p === pickup }} onPress={() => setPickup(p)} style={[styles.chip, p === pickup && styles.chipActive]}>
            <Text style={[styles.chipText, p === pickup && styles.chipTextActive]}>{t(`send.pickup_${p}` as TKey)}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.promoRow}>
        <View style={styles.grow}>
          <TextField label={t('send.promo')} value={promoInput} onChangeText={setPromoInput} autoCapitalize="characters" />
        </View>
        <Button title={t('send.apply')} variant="outline" onPress={() => setPromo(promoInput.trim() || undefined)} style={styles.apply} />
      </View>
      {promo && q && !q.promo_valid && <ErrorText message={t('send.promo_invalid')} />}

      {q && (
        <Card>
          <Line label={t('send.locker_fee')} value={formatRupiah(q.base_price)} />
          <Line label={t('send.service_fee')} value={formatRupiah(q.service_fee)} />
          {q.discount > 0 && <Line label={t('send.discount')} value={`-${formatRupiah(q.discount)}`} />}
          <Line label={t('send.total')} value={formatRupiah(q.total)} bold />
        </Card>
      )}

      <ErrorText message={formError ?? (create.error ? errorMessage(create.error) : null)} />
      <Button title={t('send.continue')} onPress={submit} busy={create.isPending} />
    </Screen>
  );
}

function Line({ label, value, bold = false }: { label: string; value: string; bold?: boolean }) {
  return (
    <View style={styles.line}>
      <Text style={bold ? styles.bold : styles.text}>{label}</Text>
      <Text style={bold ? styles.bold : styles.text}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontWeight: '700', color: theme.colors.text },
  option: { backgroundColor: theme.colors.white, borderRadius: 12, padding: 12, borderWidth: 1.5, borderColor: theme.colors.card, gap: 2 },
  optionActive: { borderColor: theme.colors.navy, backgroundColor: theme.colors.card },
  optionTitle: { fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted, fontSize: 13 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy },
  chipActive: { backgroundColor: theme.colors.navy },
  chipText: { color: theme.colors.navy, fontWeight: '600' },
  chipTextActive: { color: theme.colors.white },
  promoRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  grow: { flex: 1 },
  apply: { paddingVertical: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
  text: { color: theme.colors.text },
  bold: { color: theme.colors.text, fontWeight: '800', fontSize: 16 },
});
