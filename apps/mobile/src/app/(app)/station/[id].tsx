import { COMPARTMENT_SIZES, SIZE_INFO, type CompartmentSize } from '@lokta/shared';
import { useQueries } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Screen } from '../../../components/Screen';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

export default function CheckLockers() {
  const t = useT();
  const router = useRouter();
  const { id, size: initialSize } = useLocalSearchParams<{ id: string; size?: string }>();
  const [size, setSize] = useState<CompartmentSize>(
    (COMPARTMENT_SIZES as readonly string[]).includes(initialSize ?? '') ? (initialSize as CompartmentSize) : 'S',
  );
  const results = useQueries({
    queries: COMPARTMENT_SIZES.map((s) => ({ queryKey: ['stations', s], queryFn: () => getApi().stationOptions(s) })),
  });

  const perSize = COMPARTMENT_SIZES.map((s, i) => ({ size: s, option: results[i]?.data?.find((o) => o.stationId === id) }));
  const station = perSize.find((p) => p.option)?.option;
  const selected = perSize.find((p) => p.size === size)?.option;
  const lang = getLanguage();

  return (
    <Screen title={t('station.title')}>
      {station && (
        <Card tone="white">
          <View style={styles.row}>
            <Text style={styles.name}>{station.name}</Text>
            <Button title={t('station.change')} variant="outline" onPress={() => router.back()} style={styles.change} />
          </View>
          {!station.isOnline && <Text style={styles.offline}>{t('station.offline')}</Text>}
        </Card>
      )}
      <Text style={styles.section}>{t('station.availability')}</Text>
      {perSize.map(({ size: s, option }) => {
        const info = SIZE_INFO[s];
        const dims = `${info.dimsCm.join(' × ')} cm`;
        return (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: s === size }}
            onPress={() => setSize(s)}
            style={[styles.size, s === size && styles.sizeActive]}
          >
            <Text style={styles.sizeTitle}>{t('station.size_line', { label: info.label[lang], dims })}</Text>
            <Text style={styles.muted}>{info.examples[lang]}</Text>
            <Text style={(option?.availableOfSize ?? 0) > 0 ? styles.free : styles.offline}>
              {t('station.free', { n: option?.availableOfSize ?? 0 })}
            </Text>
          </Pressable>
        );
      })}
      <Button
        title={t('station.choose')}
        disabled={!station?.isOnline || !selected || selected.availableOfSize === 0}
        onPress={() => router.push(`/send/${id}?size=${size}`)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 17, fontWeight: '700', color: theme.colors.text },
  change: { paddingVertical: 6 },
  offline: { color: theme.colors.danger, fontWeight: '600' },
  section: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
  size: { backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 14, gap: 4, borderWidth: 1.5, borderColor: theme.colors.card },
  sizeActive: { borderColor: theme.colors.navy, backgroundColor: theme.colors.card },
  sizeTitle: { fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted },
  free: { color: theme.colors.success, fontWeight: '600' },
});
