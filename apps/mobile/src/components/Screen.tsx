import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';

type Props = { title?: string; children: ReactNode; scroll?: boolean; right?: ReactNode; left?: ReactNode };

/** Page frame from the mockups: navy header with a centred title, light body. */
export function Screen({ title, children, scroll = true, right, left }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      {title !== undefined && (
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <View style={styles.side}>{left}</View>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <View style={[styles.side, styles.sideRight]}>{right}</View>
        </View>
      )}
      {scroll ? (
        <ScrollView style={styles.body} contentContainerStyle={[styles.content, title === undefined && { paddingTop: insets.top + 16 }]}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.body, styles.content, title === undefined && { paddingTop: insets.top + 16 }]}>{children}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.colors.bg },
  header: { backgroundColor: theme.colors.navy, paddingBottom: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' },
  side: { width: 56 },
  sideRight: { alignItems: 'flex-end' },
  title: { flex: 1, textAlign: 'center', color: theme.colors.white, fontSize: 18, fontWeight: '700' },
  body: { flex: 1 },
  content: { padding: 16, gap: 16 },
});
