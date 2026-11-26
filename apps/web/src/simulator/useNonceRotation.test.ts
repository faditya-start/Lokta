import { act, renderHook } from '@testing-library/react';
import { FakeDeviceApi } from '../device/fakeApi';
import { useNonceRotation } from './useNonceRotation';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('rotates immediately and every 30 s', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useNonceRotation(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current.nonce?.nonce).toBe('n1');
  expect(result.current.secondsLeft).toBe(30);

  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(result.current.secondsLeft).toBe(20);

  await act(() => vi.advanceTimersByTimeAsync(20_000));
  expect(result.current.nonce?.nonce).toBe('n2');
});

it('keeps the last QR and retries every 5 s while failing', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useNonceRotation(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current.nonce?.nonce).toBe('n1');

  fake.failNext('rotateNonce');
  await act(() => vi.advanceTimersByTimeAsync(30_000));
  expect(result.current.failing).toBe(true);
  expect(result.current.nonce?.nonce).toBe('n1');

  await act(() => vi.advanceTimersByTimeAsync(5_000));
  expect(result.current.failing).toBe(false);
  expect(result.current.nonce?.nonce).toBe('n2');
});

it('stops rotating after unmount', async () => {
  const fake = new FakeDeviceApi();
  const { unmount } = renderHook(() => useNonceRotation(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  unmount();
  await act(() => vi.advanceTimersByTimeAsync(90_000));
  expect(fake.calls.filter((c) => c.method === 'rotateNonce')).toHaveLength(1);
});
