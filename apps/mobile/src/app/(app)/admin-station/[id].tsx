import { compartmentTone, ORDER_STATUS_LABEL, unlockRisksOrder, type AdminCompartment, type CompartmentTone } from '@lokta/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { getLanguage, useT, type TKey } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

// same legend as the simulator and the web dashboard
const TONE_COLOR: Record<CompartmentTone, { bg: string; fg: string }> = {
  available: { bg: '#E2E8F0', fg: '#334155' },
  reserved: { bg: '#FDE68A', fg: '#78350F' },
  occupied: { bg: '#0EA5E9', fg: '#FFFFFF' },
  overdue: { bg: '#FDA4AF', fg: '#4C0519' },
  open: { bg: '#10B981', fg: '#FFFFFF' },
  maintenance: { bg: '#EF4444', fg: '#FFFFFF' },
};

export default function AdminStation() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => getApi().adminStations() });
  const compartments = useQuery({ queryKey: ['admin', 'compartments', id], queryFn: () => getApi().adminStationCompartments(id) });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const station = stations.data?.find((s) => s.id === id);
  const selected = compartments.data?.find((c) => c.id === selectedId) ?? null;

  return (
    <Screen title={station?.name ?? ''}>
      <ErrorText message={compartments.error ? errorMessage(compartments.error) : null} />
      <View style={styles.grid}>
        {(compartments.data ?? []).map((c) => {
          const tone = compartmentTone(c);
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={t('admin.grid_label', { number: c.number, tone: t(`admin.tone.${tone}` as TKey) })}
              accessibilityState={{ selected: c.id === selectedId }}
              onPress={() => setSelectedId(c.id)}
              style={[styles.cell, { backgroundColor: TONE_COLOR[tone].bg }, c.id === selectedId && styles.cellSelected]}
            >
              <Text style={[styles.cellText, { color: TONE_COLOR[tone].fg }]}>#{c.number}</Text>
              <Text style={[styles.cellSize, { color: TONE_COLOR[tone].fg }]}>{c.size}</Text>
            </Pressable>
          );
        })}
      </View>
      {selected ? <CompartmentDetail key={selected.id} compartment={selected} stationId={id} /> : <Text style={styles.muted}>{t('admin.pick')}</Text>}
    </Screen>
  );
}

function CompartmentDetail({ compartment: c, stationId }: { compartment: AdminCompartment; stationId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'unlock' | 'maintenance' | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inMaintenance = c.status === 'maintenance';

  function start(next: 'unlock' | 'maintenance') {
    setMode(next);
    setReason('');
    setError(null);
    setNotice(null);
  }

  async function submit() {
    if (!mode || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'unlock') {
        await getApi().adminUnlock(c.id, reason.trim());
        setNotice(t('admin.unlock_sent', { number: c.number }));
      } else {
        await getApi().adminSetMaintenance(c.id, !inMaintenance, reason.trim());
      }
      setMode(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'compartments', stationId] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'stations'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'summary'] }),
      ]);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View accessibilityLabel={t('admin.detail', { number: c.number })}>
      <Card tone="white">
        <Text style={styles.title}>{t('admin.locker', { number: c.number, size: c.size })}</Text>
        {c.order_code && (
          <Text style={styles.text}>
            {t('admin.order_line', { code: c.order_code, status: c.order_status ? ORDER_STATUS_LABEL[c.order_status][getLanguage()] : '' })}
          </Text>
        )}
        {notice && <Text style={styles.notice}>{notice}</Text>}

        {mode === null ? (
          <>
            <Button title={t('admin.unlock')} onPress={() => start('unlock')} />
            <Button title={inMaintenance ? t('admin.end_maintenance') : t('admin.set_maintenance')} variant="outline" onPress={() => start('maintenance')} />
          </>
        ) : (
          <>
            {mode === 'unlock' && unlockRisksOrder(c) && c.order_code && <Text style={styles.warning}>{t('admin.unlock_warning', { code: c.order_code })}</Text>}
            <TextField label={t('admin.reason')} value={reason} onChangeText={setReason} multiline />
            <ErrorText message={error} />
            <Button
              title={mode === 'unlock' ? t('admin.unlock_confirm') : t('admin.save')}
              variant={mode === 'unlock' ? 'danger' : 'primary'}
              disabled={!reason.trim()}
              busy={busy}
              onPress={() => void submit()}
            />
            <Button title={t('admin.cancel')} variant="outline" onPress={() => setMode(null)} />
          </>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '22%', aspectRatio: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  cellSelected: { borderWidth: 3, borderColor: theme.colors.navy },
  cellText: { fontWeight: '800' },
  cellSize: { fontSize: 11 },
  title: { fontWeight: '700', fontSize: 16, color: theme.colors.text },
  text: { color: theme.colors.text },
  muted: { color: theme.colors.muted },
  notice: { color: theme.colors.success, fontWeight: '600' },
  warning: { color: theme.colors.warning, fontWeight: '600' },
});
