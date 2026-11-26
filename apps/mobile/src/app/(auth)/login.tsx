import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../api/errors';
import { Button } from '../../components/Button';
import { ErrorText } from '../../components/ErrorText';
import { Screen } from '../../components/Screen';
import { TextField } from '../../components/TextField';
import { SavedQrList } from '../../features/access/SavedQrList';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { theme } from '../../theme';

export default function Login() {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!email.trim() || !password) {
      setError(t('auth.fill_all'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await getApi().signIn(email.trim(), password);
      // the session gate in the root layout moves us to the app
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.brand}>
        <Text style={styles.logo}>LOKTA</Text>
        <Text style={styles.subtitle}>{t('auth.login_subtitle')}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>{t('auth.login_title')}</Text>
      <TextField label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <TextField
        label={t('auth.password')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <ErrorText message={error} />
      <Button title={t('auth.login')} onPress={submit} busy={busy} />
      <Pressable accessibilityRole="link" onPress={() => router.push('/register')}>
        <Text style={styles.link}>{t('auth.to_register')}</Text>
      </Pressable>
      <SavedQrList onOpen={(orderId) => router.push({ pathname: '/saved-qr/[id]', params: { id: orderId } })} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { alignItems: 'center', marginTop: 48, marginBottom: 16, gap: 6 },
  logo: { fontSize: 40, fontWeight: '800', color: theme.colors.navy, letterSpacing: 2 },
  subtitle: { color: theme.colors.muted },
  title: { fontSize: 22, fontWeight: '700', color: theme.colors.text },
  link: { textAlign: 'center', color: theme.colors.navy, fontWeight: '600' },
});
