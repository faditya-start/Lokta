import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { errorMessage } from '../../../api/errors';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { LanguageCard, LogoutButton, MenuItem } from '../../../components/ProfileMenu';
import { Screen } from '../../../components/Screen';
import { TextField } from '../../../components/TextField';
import { useT } from '../../../i18n';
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

      <LanguageCard>
        <MenuItem label={t('profile.security')} onPress={() => router.push('/set-pin')} />
        <MenuItem label={t('profile.notifications')} onPress={() => router.push('/notifications')} />
      </LanguageCard>

      <LogoutButton />
    </Screen>
  );
}

const styles = StyleSheet.create({
  ok: { color: theme.colors.success },
});
