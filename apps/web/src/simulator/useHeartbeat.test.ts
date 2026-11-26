import { act, renderHook } from '@testing-library/react';
import { FakeDeviceApi } from '../device/fakeApi';
import { useHeartbeat } from './useHeartbeat';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const beats = (fake: FakeDeviceApi) => fake.calls.filter((c) => c.method === 'heartbeat');

it('sends a heartbeat immediately and every 15 s', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useHeartbeat(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(beats(fake)).toEqual([{ method: 'heartbeat', args: [90, 150] }]);
  expect(result.current.ok).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(15_000));
  expect(beats(fake)).toHaveLength(2);
});

it('marks not ok and retries every 5 s on failure', async () => {
  const fake = new FakeDeviceApi();
  fake.failNext('heartbeat');
  const { result } = renderHook(() => useHeartbeat(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current.ok).toBe(false);
  await act(() => vi.advanceTimersByTimeAsync(5_000));
  expect(result.current.ok).toBe(true);
  expect(beats(fake)).toHaveLength(2);
});

it('stops after unmount', async () => {
  const fake = new FakeDeviceApi();
  const { unmount } = renderHook(() => useHeartbeat(fake));
  await act(() => vi.advanceTimersByTimeAsync(0));
  unmount();
  await act(() => vi.advanceTimersByTimeAsync(60_000));
  expect(beats(fake)).toHaveLength(1);
});
