import { useMutation } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { qrCache } from '../features/access/qrCache';
import { getLanguage, setLanguage, useT, type Language } from '../i18n';
import { getApi } from '../lib/apiInstance';
import { forgetRole } from '../lib/lastRole';
import { theme } from '../theme';
import { Button } from './Button';
import { Card } from './Card';

/** Language choice and logout, shared by the customer and courier profiles. */
export function LanguageCard({ children }: { children?: React.ReactNode }) {
  const t = useT();
  const changeLanguage = useMutation({
    mutationFn: async (lang: Language) => {
      setLanguage(lang);
      await getApi().updateProfile({ language: lang });
    },
  });
  const lang = getLanguage();
  return (
    <Card tone="light">
      <Text style={styles.label}>{t('profile.language')}</Text>
      <View style={styles.segment}>
        {(['id', 'en'] as const).map((l) => (
          <Pressable
            key={l}
            accessibilityRole="button"
            accessibilityState={{ selected: lang === l }}
            onPress={() => changeLanguage.mutate(l)}
            style={[styles.segmentItem, lang === l && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, lang === l && styles.segmentTextActive]}>{l === 'id' ? 'Bahasa Indonesia' : 'English'}</Text>
          </Pressable>
        ))}
      </View>
      {children}
    </Card>
  );
}

export function LogoutButton() {
  const t = useT();
  return (
    <Button
      title={t('profile.logout')}
      variant="outline"
      onPress={async () => {
        // saved QRs open lockers: they must not outlive the session on this device
        await qrCache.clearAll().catch(() => {});
        forgetRole();
        await getApi().signOut();
      }}
    />
  );
}

export function MenuItem({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.menu}>
      <Text style={styles.menuText}>{label}</Text>
      <Text style={styles.menuText}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  label: { fontWeight: '700', color: theme.colors.text },
  segment: { flexDirection: 'row', gap: 8 },
  segmentItem: { flex: 1, paddingVertical: 10, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.navy, alignItems: 'center' },
  segmentActive: { backgroundColor: theme.colors.navy },
  segmentText: { color: theme.colors.navy, fontWeight: '600' },
  segmentTextActive: { color: theme.colors.white },
  menu: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 },
  menuText: { fontSize: 15, color: theme.colors.text },
});
