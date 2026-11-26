import { fireEvent, renderRouter, screen, testRouter, waitFor } from 'expo-router/testing-library';
import { FakeLoktaApi } from '../src/api/fakeApi';
import type { AppNotification } from '../src/api/types';
import { groupByDay, relativeTime } from '../src/features/notifications/group';
import { setApi } from '../src/lib/apiInstance';

const at = (iso: string): AppNotification => ({ id: iso, type: 'promo', title: 't', body: null, data: {}, read_at: null, created_at: iso });

it('groups notifications by day with friendly titles', () => {
  const now = new Date(2026, 10, 26, 12, 0);
  const groups = groupByDay(
    [at(new Date(2026, 10, 26, 9).toISOString()), at(new Date(2026, 10, 25, 20).toISOString()), at(new Date(2026, 10, 23, 8).toISOString())],
    now,
  );
  expect(groups.map((g) => g.title)).toEqual(['Hari ini, 26 November 2026', 'Kemarin', '23 November 2026']);
  expect(groups.map((g) => g.items.length)).toEqual([1, 1, 1]);
});

it('formats relative times', () => {
  const now = new Date(2026, 10, 26, 12, 0);
  expect(relativeTime(new Date(2026, 10, 26, 11, 50).toISOString(), now)).toBe('10 menit lalu');
  expect(relativeTime(new Date(2026, 10, 26, 9, 0).toISOString(), now)).toBe('3 jam lalu');
  expect(relativeTime(new Date(2026, 10, 26, 11, 59, 40).toISOString(), now)).toBe('Baru saja');
});

it('opening a pickup notification marks it read and shows the QR', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/notifications' });
  await fireEvent.press(await screen.findByRole('button', { name: /Your package is ready for pickup!/ }));
  await waitFor(() => expect(api.notifications.find((n) => n.id === 'n2')!.read_at).not.toBeNull());
  expect(await screen.findByText('Paket Anda siap diambil!')).toBeTruthy();
});

it('the home bell shows the unread count', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/' });
  expect(await screen.findByText('2')).toBeTruthy();
  await api.markNotificationRead('n1');
  await testRouter.push('/notifications');
  await testRouter.back();
  expect(await screen.findByText('1')).toBeTruthy();
});
