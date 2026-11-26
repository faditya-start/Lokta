import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { qrCache } from '../../../features/access/qrCache';
import { getLanguage, setLanguage, useT, type Language } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

export default function Profile() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => api.getProfile() });
  const [form, setForm] = useState({ full_name: '', phone: '', address: '' });

  useEffect(() => {
    if (profile.data) {
      setForm({ full_name: profile.data.full_name ?? '', phone: profile.data.phone ?? '', address: profile.data.address ?? '' });
    }
  }, [profile.data]);

  const save = useMutation({
    mutationFn: () => api.updateProfile(form),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile'] }),
  });

  const changeLanguage = useMutation({
    mutationFn: async (lang: Language) => {
      setLanguage(lang);
      await api.updateProfile({ language: lang });
    },
  });

  const lang = getLanguage();

  return (
    <Screen title={t('profile.title')}>
      <Card tone="white">
        <TextField label={t('auth.full_name')} value={form.full_name} onChangeText={(v) => setForm((f) => ({ ...f, full_name: v }))} />
        <TextField label={t('auth.phone')} value={form.phone} keyboardType="phone-pad" onChangeText={(v) => setForm((f) => ({ ...f, phone: v }))} />
        <TextField label={t('profile.address')} value={form.address} multiline onChangeText={(v) => setForm((f) => ({ ...f, address: v }))} />
        <ErrorText message={save.error ? errorMessage(save.error) : null} />
        {save.isSuccess && <Text style={styles.ok}>{t('profile.saved')}</Text>}
        <Button title={t('profile.save')} onPress={() => save.mutate()} busy={save.isPending} />
      </Card>

      <Card tone="light">
        <Text style={styles.label}>{t('profile.language')}</Text>
        <View style={styles.segment}>
          {(['id', 'en'] as const).map((l) => (
            <Pressable
              key={l}
              accessibilityRole="button"
              accessibilityState={{ selected: lang === l }}
              onPress={() => changeLanguage.mutate(l)}
              style={[styles.segmentItem, lang === l && styles.segmentActive]}
            >
              <Text style={[styles.segmentText, lang === l && styles.segmentTextActive]}>{l === 'id' ? 'Bahasa Indonesia' : 'English'}</Text>
            </Pressable>
          ))}
        </View>
        <MenuItem label={t('profile.security')} onPress={() => router.push('/set-pin')} />
        <MenuItem label={t('profile.notifications')} onPress={() => router.push('/notifications')} />
      </Card>

      <Button
        title={t('profile.logout')}
        variant="outline"
        onPress={async () => {
          // saved QRs open lockers: they must not outlive the session on this device
          await qrCache.clearAll().catch(() => {});
          await api.signOut();
        }}
      />
    </Screen>
  );
}

function MenuItem({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menu}>
      <Text style={styles.menuText}>{label}</Text>
      <Text style={styles.menuText}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ok: { color: theme.colors.success },
  label: { fontWeight: '700', color: theme.colors.text },
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy, alignItems: 'center' },
  segmentActive: { backgroundColor: theme.colors.navy },
  segmentText: { color: theme.colors.navy, fontWeight: '600' },
  segmentTextActive: { color: theme.colors.white },
  menu: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  menuText: { fontSize: 15, color: theme.colors.text },
});
