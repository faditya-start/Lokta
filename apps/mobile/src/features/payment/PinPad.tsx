import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ErrorText } from '../../components/ErrorText';
import { useT } from '../../i18n';
import { theme } from '../../theme';

type Props = {
  title: string;
  onComplete: (pin: string) => void;
  error?: string | null;
  disabled?: boolean;
  /** Change this value to clear the entered digits (e.g. after a wrong PIN or a new step). */
  resetKey?: unknown;
};

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'] as const;

/** Six-digit PIN entry from the Payment mockup: dots plus a keypad. */
export function PinPad({ title, onComplete, error, disabled = false, resetKey }: Props) {
  const t = useT();
  const [pin, setPin] = useState('');

  useEffect(() => setPin(''), [resetKey, error]);

  function press(key: (typeof KEYS)[number]) {
    if (disabled) return;
    if (key === 'del') return setPin((p) => p.slice(0, -1));
    if (!key || pin.length >= 6) return;
    const next = pin + key;
    setPin(next);
    if (next.length === 6) onComplete(next);
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.dots} accessibilityLabel={`${pin.length} / 6`}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={[styles.dot, i < pin.length && styles.dotFilled]} />
        ))}
      </View>
      <ErrorText message={error} />
      <View style={styles.grid}>
        {KEYS.map((key, i) =>
          key === '' ? (
            <View key={i} style={styles.key} />
          ) : (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={key === 'del' ? t('pin.delete') : key}
              disabled={disabled}
              onPress={() => press(key)}
              style={styles.key}
            >
              <Text style={styles.keyText}>{key === 'del' ? '⌫' : key}</Text>
            </Pressable>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 16 },
  title: { fontSize: 16, fontWeight: '600', color: theme.colors.text },
  dots: { flexDirection: 'row', gap: 14 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5, borderColor: theme.colors.navy },
  dotFilled: { backgroundColor: theme.colors.navy },
  grid: { flexDirection: 'row', flexWrap: 'wrap', width: 270 },
  key: { width: 90, height: 64, alignItems: 'center', justifyContent: 'center' },
  keyText: { fontSize: 26, color: theme.colors.text },
});
