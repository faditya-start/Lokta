import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useT } from '../../../i18n';
import { theme } from '../../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };

export default function AdminTabsLayout() {
  const t = useT();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.navy,
        tabBarInactiveTintColor: theme.colors.muted,
        tabBarStyle: { height: 64, paddingBottom: 8 },
      }}
    >
      <Tabs.Screen name="overview" options={{ title: t('tabs.overview'), tabBarAccessibilityLabel: t('tabs.overview'), tabBarIcon: icon('grid-outline') }} />
      <Tabs.Screen name="stations" options={{ title: t('tabs.stations'), tabBarAccessibilityLabel: t('tabs.stations'), tabBarIcon: icon('business-outline') }} />
      <Tabs.Screen name="admin-profile" options={{ title: t('tabs.profile'), tabBarAccessibilityLabel: t('tabs.profile'), tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}
