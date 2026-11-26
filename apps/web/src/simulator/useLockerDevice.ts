import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompartmentRow, DeviceApi, StationInfo } from '../device/types';
import { initialLockerState, reduce, type LockerEvent, type LockerInput, type LockerState } from './engine';

type Initial = { station: StationInfo; compartments: CompartmentRow[] };

/** Runs the locker engine against a DeviceApi: realtime in, sensor reports out. */
export function useLockerDevice(api: DeviceApi, initial: Initial) {
  const stateRef = useRef<LockerState | null>(null);
  if (stateRef.current === null) {
    stateRef.current = reduce(initialLockerState, {
      type: 'loaded', station: initial.station, compartments: initial.compartments, now: Date.now(),
    }).state;
  }
  const [state, setState] = useState<LockerState>(stateRef.current);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const alive = useRef(false);

  const run = useCallback(
    (event: LockerEvent) => {
      if (!alive.current || !stateRef.current) return;
      const { state: next, effects } = reduce(stateRef.current, event);
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
      for (const effect of effects) {
        if (effect.kind === 'report') {
          api.report(effect.compartmentId, effect.event).catch((error: unknown) =>
            run({
              type: 'report_failed',
              compartmentId: effect.compartmentId,
              event: effect.event,
              message: error instanceof Error ? error.message : String(error),
              now: Date.now(),
            }),
          );
        } else {
          const timer = setTimeout(() => {
            timers.current.delete(timer);
            run({ ...effect.event, now: Date.now() });
          }, effect.afterMs);
          timers.current.add(timer);
        }
      }
    },
    [api],
  );

  useEffect(() => {
    alive.current = true;
    const pending = timers.current;
    const unsubscribe = api.subscribe(initial.station.id, {
      onCommand: (command) => run({ type: 'unlock_command', command, now: Date.now() }),
      onCompartment: (row) => run({ type: 'remote_update', row, now: Date.now() }),
      onStatus: (status) => run({ type: 'connection', online: status === 'SUBSCRIBED', now: Date.now() }),
    });
    const ticker = setInterval(() => run({ type: 'tick', now: Date.now() }), 1000);
    return () => {
      alive.current = false;
      unsubscribe();
      clearInterval(ticker);
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, [api, initial.station.id, run]);

  const dispatch = useCallback((input: LockerInput) => run({ ...input, now: Date.now() } as LockerEvent), [run]);

  return { state, dispatch };
}
