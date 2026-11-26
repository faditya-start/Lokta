import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { qrCache } from '../features/access/qrCache';
import { createQueryClient } from '../lib/queryClient';
import { useSession } from '../lib/useSession';
import { theme } from '../theme';

export default function RootLayout() {
  const [queryClient] = useState(createQueryClient);
  const session = useSession();

  // a different (or no) user must never see the previous user's cached data —
  // clear only on an actual change of user, not when the session first resolves
  const previousUser = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (session.status === 'loading') return;
    if (previousUser.current !== undefined && previousUser.current !== session.userId) queryClient.clear();
    previousUser.current = session.userId;
    // a shared device: saved QRs of anyone else are dropped as soon as someone signs in
    if (session.userId) void qrCache.keepOnlyUser(session.userId).catch(() => {});
  }, [session.userId, session.status, queryClient]);

  if (session.status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}>
        <ActivityIndicator color={theme.colors.navy} />
      </View>
    );
  }

  const signedIn = session.status === 'signed_in';
  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={signedIn} redirectTo="/login">
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn} redirectTo="/">
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* works signed in or out: saved QRs must open even when the session cannot be restored offline */}
        <Stack.Screen name="saved-qr/[id]" />
      </Stack>
    </QueryClientProvider>
  );
}
