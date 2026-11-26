import { act, renderHook } from '@testing-library/react';
import { FakeDeviceApi } from '../device/fakeApi';
import type { UnlockCommand } from '../device/types';
import { seedRows, station } from './testSeed';
import { useLockerDevice } from './useLockerDevice';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const command = (id: string, compartment_id: string, purpose: UnlockCommand['purpose'] = 'dropoff'): UnlockCommand => ({
  id, compartment_id, purpose, status: 'pending', created_at: new Date().toISOString(),
});

const reports = (fake: FakeDeviceApi) => fake.calls.filter((c) => c.method === 'report').map((c) => c.args);

it('opens on a realtime command and reports door_open after the animation', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  expect(result.current.state.compartments.c13!.phase).toBe('opening');
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(result.current.state.compartments.c13!.phase).toBe('open');
  expect(reports(fake)).toEqual([['c13', 'door_open']]);
});

it('dispatches UI events with the current time', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  await act(() => vi.advanceTimersByTimeAsync(600));
  await act(async () => result.current.dispatch({ type: 'parcel', compartmentId: 'c13', present: true }));
  await act(async () => result.current.dispatch({ type: 'door_closed', compartmentId: 'c13' }));
  expect(reports(fake)).toEqual([['c13', 'door_open'], ['c13', 'parcel_in'], ['c13', 'door_close']]);
});

it('logs a failed report instead of crashing', async () => {
  const fake = new FakeDeviceApi();
  fake.failNext('report', new Error('boom'));
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(result.current.state.log[0]).toMatchObject({ level: 'error' });
  expect(result.current.state.log[0]!.text).toContain('boom');
});

it('goes offline when the channel errors and back online on resubscribe', () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitStatus('CHANNEL_ERROR'));
  expect(result.current.state.online).toBe(false);
  expect(result.current.state.kiosk).toEqual({ kind: 'offline' });
  act(() => fake.emitStatus('SUBSCRIBED'));
  expect(result.current.state.online).toBe(true);
});

it('restores an open door after reload', () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() =>
    useLockerDevice(fake, { station, compartments: seedRows({ c13: { door_state: 'open' } }) }),
  );
  expect(result.current.state.compartments.c13!.phase).toBe('open');
});

it('applies realtime compartment updates', () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitCompartment({ ...seedRows()[1]!, status: 'occupied', has_parcel: true }));
  expect(result.current.state.compartments.c13!.status).toBe('occupied');
});

it('cleans up the subscription and timers on unmount', async () => {
  const fake = new FakeDeviceApi();
  const { unmount } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  unmount();
  expect(fake.subscriberCount).toBe(0);
  await act(() => vi.advanceTimersByTimeAsync(5000));
  expect(reports(fake)).toEqual([]);
});

it('replays pending commands issued while not subscribed, once', async () => {
  const fake = new FakeDeviceApi();
  fake.pending = [command('kA', 'c13')];
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current.state.compartments.c13!.phase).toBe('opening');

  // the same command arriving over realtime (or a second SUBSCRIBED) must not be applied twice
  act(() => fake.emitCommand(command('kA', 'c13')));
  act(() => fake.emitStatus('SUBSCRIBED'));
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(reports(fake)).toEqual([['c13', 'door_open']]);
});

it('asks only for commands from the last 60 s', async () => {
  const fake = new FakeDeviceApi();
  renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(fake.calls).toContainEqual({ method: 'recentPendingCommands', args: [station.id, 60_000] });
});

it('stays offline while the link is unhealthy even when subscribed', () => {
  const fake = new FakeDeviceApi();
  const { result, rerender } = renderHook(
    ({ healthy }) => useLockerDevice(fake, { station, compartments: seedRows() }, { healthy }),
    { initialProps: { healthy: false } },
  );
  act(() => fake.emitStatus('SUBSCRIBED'));
  expect(result.current.state.online).toBe(false);
  rerender({ healthy: true });
  expect(result.current.state.online).toBe(true);
});

it('retries a failed report in order before sending later reports', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  await act(() => vi.advanceTimersByTimeAsync(600));

  fake.failNext('report');
  await act(async () => result.current.dispatch({ type: 'parcel', compartmentId: 'c13', present: true }));
  await act(async () => result.current.dispatch({ type: 'door_closed', compartmentId: 'c13' }));
  expect(reports(fake)).toEqual([['c13', 'door_open'], ['c13', 'parcel_in']]); // close waits behind the failed report

  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(reports(fake)).toEqual([['c13', 'door_open'], ['c13', 'parcel_in'], ['c13', 'parcel_in'], ['c13', 'door_close']]);
});

it('retries a failed door_open so the command still gets executed', async () => {
  const fake = new FakeDeviceApi();
  fake.failNext('report');
  renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  await act(() => vi.advanceTimersByTimeAsync(600));
  await act(() => vi.advanceTimersByTimeAsync(2000));
  expect(reports(fake)).toEqual([['c13', 'door_open'], ['c13', 'door_open']]);
});

it('ignores server compartment updates while its reports are still pending', async () => {
  const fake = new FakeDeviceApi();
  const { result } = renderHook(() => useLockerDevice(fake, { station, compartments: seedRows() }));
  act(() => fake.emitStatus('SUBSCRIBED'));
  act(() => fake.emitCommand(command('k1', 'c13')));
  await act(() => vi.advanceTimersByTimeAsync(600));
  fake.failNext('report');
  await act(async () => result.current.dispatch({ type: 'parcel', compartmentId: 'c13', present: true }));
  act(() => fake.emitCompartment({ ...seedRows()[1]!, has_parcel: false }));
  expect(result.current.state.compartments.c13!.has_parcel).toBe(true);
});
