import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text } from 'react-native';
import { Card } from '../../../components/Card';
import { LanguageCard, LogoutButton } from '../../../components/ProfileMenu';
import { Screen } from '../../../components/Screen';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

export default function AdminProfile() {
  const t = useT();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getApi().getProfile() });
  return (
    <Screen title={t('profile.title')}>
      {profile.data && (
        <Card tone="white">
          <Text style={styles.name}>{profile.data.full_name}</Text>
          <Text style={styles.muted}>{t('admin.role_label')}</Text>
        </Card>
      )}
      <LanguageCard />
      <LogoutButton />
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 18, fontWeight: '700', color: theme.colors.text },
  muted: { color: theme.colors.muted },
});
