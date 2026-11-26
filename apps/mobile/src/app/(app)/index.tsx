import { useQuery } from '@tanstack/react-query';
import { Text } from 'react-native';
import { Screen } from '../../components/Screen';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';

// Temporary Home; replaced by the tab shell in Task 4.
export default function Home() {
  const t = useT();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getApi().getProfile() });
  return (
    <Screen>
      <Text style={{ fontSize: 22, fontWeight: '700' }}>{t('home.greeting', { name: profile.data?.full_name ?? '' })}</Text>
    </Screen>
  );
}
