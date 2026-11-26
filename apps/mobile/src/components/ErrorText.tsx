import { StyleSheet, Text } from 'react-native';
import { theme } from '../theme';

export function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" style={styles.text}>
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { color: theme.colors.danger, fontSize: 14 } });
