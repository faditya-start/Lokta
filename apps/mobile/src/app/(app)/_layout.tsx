import { Stack } from 'expo-router';
import { useUserRealtime } from '../../lib/realtime';

export default function AppLayout() {
  useUserRealtime();
  return <Stack screenOptions={{ headerShown: false }} />;
}
