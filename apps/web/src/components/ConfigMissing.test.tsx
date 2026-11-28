import { render, screen } from '@testing-library/react';
import { ConfigMissing, isConfigured } from './ConfigMissing';

it('a missing key explains how to fix it instead of a blank page', () => {
  render(<ConfigMissing />);
  expect(screen.getByRole('heading', { name: 'Konfigurasi web belum lengkap' })).toBeInTheDocument();
  expect(screen.getByText(/VITE_SUPABASE_PUBLISHABLE_KEY/)).toBeInTheDocument();
  expect(screen.getByText(/apps\/web\/\.env\.local/)).toBeInTheDocument();
});

it('needs both the URL and the key', () => {
  expect(isConfigured({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' })).toBe(true);
  expect(isConfigured({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_PUBLISHABLE_KEY: '' })).toBe(false);
  expect(isConfigured({})).toBe(false);
});
