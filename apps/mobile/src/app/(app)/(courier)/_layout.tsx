import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { LocationReportingContext, useLocationReporting } from '../../../features/courier/useLocationReporting';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { theme } from '../../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };

export default function CourierTabsLayout() {
  const t = useT();
  // courierTasks returns only this courier's or unclaimed parcels: a courier_id means it is theirs
  const tasks = useQuery({ queryKey: ['courierTasks'], queryFn: () => getApi().courierTasks() });
  const carrying = (tasks.data ?? []).some((task) => task.status === 'in_transit' && task.courier_id !== null);
  // this layout stays mounted under the station session, so sharing continues while dropping off
  const location = useLocationReporting(carrying);
  return (
    <LocationReportingContext.Provider value={location}>
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.navy,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: { height: 64, paddingBottom: 8 },
      }}
    >
      <Tabs.Screen name="tasks" options={{ title: t('tabs.tasks'), tabBarAccessibilityLabel: t('tabs.tasks'), tabBarIcon: icon('cube-outline') }} />
      <Tabs.Screen name="history" options={{ title: t('tabs.history'), tabBarAccessibilityLabel: t('tabs.history'), tabBarIcon: icon('time-outline') }} />
      <Tabs.Screen name="courier-profile" options={{ title: t('tabs.profile'), tabBarAccessibilityLabel: t('tabs.profile'), tabBarIcon: icon('person-outline') }} />
    </Tabs>
    </LocationReportingContext.Provider>
  );
}
