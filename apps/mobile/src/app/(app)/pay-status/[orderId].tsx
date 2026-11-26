import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';
import { theme } from '../../../theme';

export default function PaymentStatus() {
  const t = useT();
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  return (
    <Screen title={t('pay.title')}>
      <View style={styles.hero}>
        <Ionicons name="checkmark-circle-outline" size={96} color={theme.colors.navy} />
        <Text style={styles.title}>{t('pay.success')}</Text>
        <Text style={styles.muted}>{t('pay.success_sub')}</Text>
      </View>
      <Card tone="white">
        <Text style={styles.next}>{t('pay.next')}</Text>
        <Text style={styles.text}>• {t('pay.next_1')}</Text>
        <Text style={styles.text}>• {t('pay.next_2')}</Text>
      </Card>
      <Button title={t('pay.view_details')} onPress={() => router.replace(`/order/${orderId}`)} />
      <Button title={t('pay.back_home')} variant="outline" onPress={() => router.replace('/')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 8, marginVertical: 24 },
  title: { fontSize: 22, fontWeight: '800', color: theme.colors.text },
  muted: { color: theme.colors.muted },
  next: { fontWeight: '700', textAlign: 'center', color: theme.colors.text },
  text: { color: theme.colors.text },
});
