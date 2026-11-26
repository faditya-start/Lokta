export const theme = {
  colors: {
    navy: '#0A3D7A',
    card: '#E6EEF8',
    bg: '#F5F8FC',
    text: '#0F172A',
    muted: '#64748B',
    border: '#CBD5E1',
    white: '#FFFFFF',
    success: '#16A34A',
    danger: '#DC2626',
    warning: '#D97706',
  },
  radius: { card: 16, pill: 999 },
  space: (n: number) => n * 4,
} as const;
