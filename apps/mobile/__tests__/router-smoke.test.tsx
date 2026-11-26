import { renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { theme } from '../src/theme';

it('renders a route through Expo Router', async () => {
  await renderRouter({ index: () => <Text>LOKTA</Text> }, { initialUrl: '/' });
  expect(screen.getByText('LOKTA')).toBeTruthy();
  expect(screen).toHavePathname('/');
  expect(theme.colors.navy).toBe('#0A3D7A');
});
