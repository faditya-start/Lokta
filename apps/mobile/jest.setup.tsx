// react-native-maps needs native views; render plain containers in tests.
jest.mock('react-native-maps', () => {
  const { View } = jest.requireActual('react-native');
  const MapView = ({ children }: { children?: unknown }) => children ?? null;
  const Marker = () => null;
  const Polyline = () => null;
  return { __esModule: true, default: MapView, Marker, Polyline, PROVIDER_GOOGLE: 'google', View };
});

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'notification-id'),
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
}));

jest.mock('expo-secure-store', () => {
  const data = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => data.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void data.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void data.delete(k)),
  };
});

// react-native-qrcode-svg draws with react-native-svg; tests only need the encoded value.
jest.mock('react-native-qrcode-svg', () => {
  const { Text } = jest.requireActual('react-native');
  return { __esModule: true, default: ({ value, testID }: { value: string; testID?: string }) => <Text testID={testID}>{value}</Text> };
});

// Unit tests never touch Supabase; replace the SQLite-backed auth storage with memory.
jest.mock('./src/lib/storage', () => {
  const data = new Map<string, string>();
  return {
    authStorage: {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    },
  };
});
