import { COMPARTMENT_SIZES, SIZE_INFO, type CompartmentSize } from '@lokta/shared';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { rankForDisplay, reasonLabel } from '../../../features/stations/rank';
import { StationMap } from '../../../features/stations/StationMap';
import { useUserLocation } from '../../../features/stations/useUserLocation';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatDistance } from '../../../lib/format';
import { theme } from '../../../theme';

export default function Maps() {
  const t = useT();
  const router = useRouter();
  const [size, setSize] = useState<CompartmentSize>('S');
  const [search, setSearch] = useState('');
  const { location, status } = useUserLocation();
  const stations = useQuery({ queryKey: ['stations', size], queryFn: () => getApi().stationOptions(size) });

  const ranked = useMemo(() => (stations.data ? rankForDisplay(location, stations.data) : []), [stations.data, location]);
  const query = search.trim().toLowerCase();
  const visible = query ? ranked.filter((r) => r.station.name.toLowerCase().includes(query)) : ranked;
  const open = (id: string) => router.push(`/station/${id}?size=${size}`);

  return (
    <Screen title={t('maps.title')}>
      {status === 'denied' && <Text style={styles.banner}>{t('maps.location_denied')}</Text>}
      <StationMap user={location} stations={visible} onSelect={open} />
      <TextField label={t('maps.search')} value={search} onChangeText={setSearch} placeholder="MRT, KRL, apartemen…" />
      <View style={styles.sizes}>
        {COMPARTMENT_SIZES.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityState={{ selected: s === size }}
            onPress={() => setSize(s)}
            style={[styles.size, s === size && styles.sizeActive]}
          >
            <Text style={[styles.sizeText, s === size && styles.sizeTextActive]}>{SIZE_INFO[s].label[getLanguage()]}</Text>
          </Pressable>
        ))}
      </View>
      {stations.isSuccess && visible.length === 0 && <Text style={styles.muted}>{t('maps.empty')}</Text>}
      {visible.map((r) => (
        <Pressable
          key={r.station.stationId}
          accessibilityRole="button"
          accessibilityLabel={r.station.name}
          onPress={() => open(r.station.stationId)}
          style={[styles.row, r.recommended && styles.rowRecommended]}
        >
          <View style={styles.rowTop}>
            <Text style={styles.name}>{r.station.name}</Text>
            <Text style={styles.muted}>{formatDistance(r.score.distanceKm)}</Text>
          </View>
          <Text style={r.station.isOnline ? styles.available : styles.muted}>
            {t('maps.available', { n: r.station.availableOfSize })}
          </Text>
          <View style={styles.badges}>
            {r.recommended && <Text style={[styles.badge, styles.badgeRecommended]}>{t('advisor.recommended')}</Text>}
            {r.score.reasons.map((reason) => (
              <Text key={reason} style={[styles.badge, reason === 'offline' || reason === 'no_size' ? styles.badgeBad : null]}>
                {reasonLabel(reason)}
              </Text>
            ))}
          </View>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#FEF3C7', color: '#92400E', padding: 12, borderRadius: 12 },
  sizes: { flexDirection: 'row', gap: 8 },
  size: { flex: 1, paddingVertical: 8, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy, alignItems: 'center' },
  sizeActive: { backgroundColor: theme.colors.navy },
  sizeText: { color: theme.colors.navy, fontWeight: '600' },
  sizeTextActive: { color: theme.colors.white },
  row: { backgroundColor: theme.colors.white, borderRadius: theme.radius.card, padding: 14, gap: 6, borderWidth: 1, borderColor: theme.colors.card },
  rowRecommended: { borderColor: theme.colors.success },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between' },
  name: { fontWeight: '700', fontSize: 15, color: theme.colors.text },
  available: { color: theme.colors.success },
  muted: { color: theme.colors.muted },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { fontSize: 11, color: theme.colors.navy, backgroundColor: theme.colors.card, paddingHorizontal: 8, paddingVertical: 3, borderRadius: theme.radius.pill, overflow: 'hidden' },
  badgeRecommended: { backgroundColor: '#DCFCE7', color: theme.colors.success },
  badgeBad: { backgroundColor: '#FEE2E2', color: theme.colors.danger },
});
