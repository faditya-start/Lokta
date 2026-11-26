import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompartmentRow, DeviceApi, StationInfo, UnlockCommand } from '../device/types';
import {
  initialLockerState,
  PENDING_COMMAND_WINDOW_MS,
  reduce,
  type LockerEvent,
  type LockerInput,
  type LockerState,
} from './engine';

type Initial = { station: StationInfo; compartments: CompartmentRow[] };
type Options = {
  /** Other link checks (heartbeat, QR rotation). The station is online only if these and the channel are OK. */
  healthy?: boolean;
};

/** Runs the locker engine against a DeviceApi: realtime in, sensor reports out. */
export function useLockerDevice(api: DeviceApi, initial: Initial, { healthy = true }: Options = {}) {
  const stateRef = useRef<LockerState | null>(null);
  if (stateRef.current === null) {
    stateRef.current = reduce(initialLockerState, {
      type: 'loaded', station: initial.station, compartments: initial.compartments, now: Date.now(),
    }).state;
  }
  const [state, setState] = useState<LockerState>(stateRef.current);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const alive = useRef(false);
  const seenCommands = useRef(new Set<string>());
  const channelOk = useRef(false);
  const healthyRef = useRef(healthy);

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

  const applyCommand = useCallback(
    (command: UnlockCommand) => {
      if (seenCommands.current.has(command.id)) return;
      seenCommands.current.add(command.id);
      run({ type: 'unlock_command', command, now: Date.now() });
    },
    [run],
  );

  const syncConnection = useCallback(() => {
    run({ type: 'connection', online: channelOk.current && healthyRef.current, now: Date.now() });
  }, [run]);

  useEffect(() => {
    healthyRef.current = healthy;
    syncConnection();
  }, [healthy, syncConnection]);

  useEffect(() => {
    alive.current = true;
    syncConnection();
    const pending = timers.current;
    const unsubscribe = api.subscribe(initial.station.id, {
      onCommand: applyCommand,
      onCompartment: (row) => run({ type: 'remote_update', row, now: Date.now() }),
      onStatus: (status) => {
        channelOk.current = status === 'SUBSCRIBED';
        syncConnection();
        if (status !== 'SUBSCRIBED') return;
        // commands created while we were not listening (loading, reconnecting) — recent ones only
        api
          .recentPendingCommands(initial.station.id, PENDING_COMMAND_WINDOW_MS)
          .then((commands) => commands.forEach(applyCommand))
          .catch(() => {});
      },
    });
    const ticker = setInterval(() => run({ type: 'tick', now: Date.now() }), 1000);
    return () => {
      alive.current = false;
      unsubscribe();
      clearInterval(ticker);
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, [api, initial.station.id, run, applyCommand, syncConnection]);

  const dispatch = useCallback((input: LockerInput) => run({ ...input, now: Date.now() } as LockerEvent), [run]);

  return { state, dispatch };
}
