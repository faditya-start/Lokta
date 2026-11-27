import { useQuery } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { LogoutButton } from '../../components/ProfileMenu';
import { setLanguage, useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { lastRole, rememberRole } from '../../lib/lastRole';
import { useSession } from '../../lib/useSession';
import { useAdminRealtime, useUserRealtime } from '../../lib/realtime';
import { theme } from '../../theme';

const HOME = { customer: '/', courier: '/tasks', admin: '/overview' } as const;

export default function AppLayout() {
  useUserRealtime();
  const t = useT();
  const session = useSession();
  const profile = useQuery({ queryKey: ['profile'], queryFn: () => getApi().getProfile() });
  useEffect(() => {
    if (profile.data?.language) setLanguage(profile.data.language);
  }, [profile.data?.language]);
  useEffect(() => {
    if (profile.data) rememberRole(profile.data.id, profile.data.role);
  }, [profile.data]);

  // offline cold start: route by the last role seen here instead of spinning forever.
  // errorUpdatedAt stays set through a screen's own refetch, so the gate never drops back to
  // the spinner (that would unmount the whole Stack and loop).
  const role = profile.data?.role ?? (profile.errorUpdatedAt > 0 && session.status !== 'loading' ? lastRole(session.userId) : undefined);
  useAdminRealtime(role === 'admin');
  if (!role) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.navy} />
      </View>
    );
  }

  if (role !== 'customer' && role !== 'courier' && role !== 'admin') {
    // device accounts belong to the locker simulator
    return (
      <View style={styles.center}>
        <Text style={styles.title}>{t('app.role_refused')}</Text>
        <Text style={styles.hint}>{t('app.role_refused_hint')}</Text>
        <LogoutButton />
      </View>
    );
  }

  // every guard sends a refused route to this role's own home: with three roles a fixed
  // redirect could bounce between two guards forever
  const home = HOME[role];

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={role === 'customer'} redirectTo={home}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="station/[id]" />
        <Stack.Screen name="send/[stationId]" />
        <Stack.Screen name="pay/[orderId]" />
        <Stack.Screen name="pay-status/[orderId]" />
        <Stack.Screen name="order/[id]" />
        <Stack.Screen name="qr/[id]" />
        <Stack.Screen name="overdue/[id]" />
        <Stack.Screen name="notifications" />
        <Stack.Screen name="set-pin" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'courier'} redirectTo={home}>
        <Stack.Screen name="(courier)" />
        <Stack.Screen name="courier-station/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={role === 'admin'} redirectTo={home}>
        <Stack.Screen name="(admin)" />
        <Stack.Screen name="admin-station/[id]" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12, backgroundColor: theme.colors.bg },
  title: { fontSize: 18, fontWeight: '700', color: theme.colors.text, textAlign: 'center' },
  hint: { color: theme.colors.muted, textAlign: 'center' },
});
