import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View, type ColorValue } from 'react-native';
import { useT } from '../../../i18n';
import { theme } from '../../../theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };

export default function TabsLayout() {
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
      <Tabs.Screen name="index" options={{ title: t('tabs.home'), tabBarAccessibilityLabel: t('tabs.home'), tabBarIcon: icon('home-outline') }} />
      <Tabs.Screen name="maps" options={{ title: t('tabs.maps'), tabBarAccessibilityLabel: t('tabs.maps'), tabBarIcon: icon('map-outline') }} />
      <Tabs.Screen
        name="scan"
        options={{
          title: t('tabs.scan'),
          tabBarAccessibilityLabel: t('tabs.scan'),
          tabBarIcon: () => (
            <View style={styles.scan}>
              <Ionicons name="qr-code-outline" size={26} color={theme.colors.white} />
            </View>
          ),
        }}
      />
      <Tabs.Screen name="orders" options={{ title: t('tabs.orders'), tabBarAccessibilityLabel: t('tabs.orders'), tabBarIcon: icon('receipt-outline') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile'), tabBarAccessibilityLabel: t('tabs.profile'), tabBarIcon: icon('person-outline') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  scan: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: theme.colors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -24,
    borderWidth: 4,
    borderColor: theme.colors.white,
  },
});
