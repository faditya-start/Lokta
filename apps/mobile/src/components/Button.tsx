import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { theme } from '../theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'danger';
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
};

export function Button({ title, onPress, variant = 'primary', disabled = false, busy = false, style }: Props) {
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={[styles.base, styles[variant], inactive && styles.inactive, style]}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'outline' ? theme.colors.navy : theme.colors.white} />
      ) : (
        <Text style={[styles.text, variant === 'outline' && styles.outlineText]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: theme.radius.pill, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: theme.colors.navy },
  danger: { backgroundColor: theme.colors.danger },
  outline: { borderWidth: 1.5, borderColor: theme.colors.navy, backgroundColor: theme.colors.white },
  inactive: { opacity: 0.5 },
  text: { color: theme.colors.white, fontWeight: '700', fontSize: 16 },
  outlineText: { color: theme.colors.navy },
});
