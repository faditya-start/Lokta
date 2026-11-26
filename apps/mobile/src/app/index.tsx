import { Text, View } from 'react-native';
import { theme } from '../theme';

export default function Index() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}>
      <Text style={{ color: theme.colors.navy, fontSize: 28, fontWeight: '700' }}>LOKTA</Text>
    </View>
  );
}
