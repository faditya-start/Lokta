import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { theme } from '../theme';

export function Card({ children, style, tone = 'light' }: { children: ReactNode; style?: ViewStyle; tone?: 'light' | 'white' | 'navy' }) {
  return <View style={[styles.card, styles[tone], style]}>{children}</View>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={styles.section}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: { borderRadius: theme.radius.card, padding: 16, gap: 8 },
  light: { backgroundColor: theme.colors.card },
  white: { backgroundColor: theme.colors.white, borderWidth: 1, borderColor: theme.colors.card },
  navy: { backgroundColor: theme.colors.navy },
  section: { fontSize: 16, fontWeight: '700', color: theme.colors.text },
});
