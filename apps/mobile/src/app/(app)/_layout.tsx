import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { setLanguage } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { useUserRealtime } from '../../lib/realtime';

export default function AppLayout() {
  useUserRealtime();
  // the language chosen in Profile is stored on the server; apply it whenever the profile loads
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getApi().getProfile() });
  useEffect(() => {
    if (profile.data?.language) setLanguage(profile.data.language);
  }, [profile.data?.language]);
  return <Stack screenOptions={{ headerShown: false }} />;
}
