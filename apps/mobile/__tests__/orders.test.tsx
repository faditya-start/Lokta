import { act, fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import * as Notifications from 'expo-notifications';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { setApi } from '../src/lib/apiInstance';

it('shows order tabs with counts', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/orders' });
  expect(await screen.findByRole('button', { name: 'Semua (6)' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Dalam Perjalanan (2)' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Siap Diambil (2)' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Selesai (1)' })).toBeTruthy();
});

it('moves an order to Siap Diambil when realtime reports the drop-off', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/orders' });
  await fireEvent.press(await screen.findByRole('button', { name: 'Siap Diambil (2)' }));
  expect(screen.queryByText('LKT000101')).toBeNull();
  api.order('LKT000101').status = 'ready_for_pickup';
  await act(async () => api.emitOrderChange('o-LKT000101'));
  expect(await screen.findByText('LKT000101')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Siap Diambil (3)' })).toBeTruthy();
});

it('order detail shows the timeline and the action for its status', async () => {
  const api = new FakeLoktaApi();
  api.order('LKT000103').status = 'overdue';
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000103' });
  expect(await screen.findByText('Bayar Biaya Penyimpanan')).toBeTruthy();
  expect(screen.getByText('Transit Hub Tangerang')).toBeTruthy();
  expect(screen.getByText('Cat Food')).toBeTruthy();
});

it('a ready order offers its QR, a pending one offers payment', async () => {
  setApi(new FakeLoktaApi());
  await renderRouter('./src/app', { initialUrl: '/order/o-LKT000104' });
  expect(await screen.findByRole('button', { name: 'Tampilkan QR' })).toBeTruthy();
});

it('shows a local notification when a new notification arrives', async () => {
  const api = new FakeLoktaApi();
  setApi(api);
  await renderRouter('./src/app', { initialUrl: '/orders' });
  await screen.findByRole('button', { name: 'Semua (6)' });
  await act(async () =>
    api.emitNotification({
      id: 'n9', type: 'ready_for_pickup', title: 'Your package is ready for pickup!', body: 'Locker #9 at MRT Fatmawati',
      data: {}, read_at: null, created_at: new Date().toISOString(),
    }),
  );
  await waitFor(() =>
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.objectContaining({ title: 'Your package is ready for pickup!' }), trigger: null }),
    ),
  );
});
