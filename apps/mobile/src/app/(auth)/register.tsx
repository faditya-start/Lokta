import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { errorMessage } from '../../api/errors';
import { Button } from '../../components/Button';
import { ErrorText } from '../../components/ErrorText';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { theme } from '../../theme';

export default function Register() {
  const t = useT();
  const router = useRouter();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  async function submit() {
    const { fullName, email, phone, password, confirm } = form;
    if (!fullName.trim() || !email.trim() || !phone.trim() || !password) return setError(t('auth.fill_all'));
    if (password.length < 8) return setError(t('auth.password_short'));
    if (password !== confirm) return setError(t('auth.password_mismatch'));
    setBusy(true);
    setError(null);
    try {
      await getApi().signUp({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim(), password });
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen title={t('auth.register_title')}>
      <TextField label={t('auth.full_name')} value={form.fullName} onChangeText={set('fullName')} autoComplete="name" />
      <TextField label={t('auth.email')} value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" />
      <TextField label={t('auth.phone')} value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
      <TextField label={t('auth.password')} value={form.password} onChangeText={set('password')} secureTextEntry />
      <TextField label={t('auth.confirm_password')} value={form.confirm} onChangeText={set('confirm')} secureTextEntry />
      <ErrorText message={error} />
      <Button title={t('auth.register')} onPress={submit} busy={busy} />
      <Pressable accessibilityRole="link" onPress={() => router.back()}>
        <Text style={styles.link}>{t('auth.to_login')}</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({ link: { textAlign: 'center', color: theme.colors.navy, fontWeight: '600' } });
