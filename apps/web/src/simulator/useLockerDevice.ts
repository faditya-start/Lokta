import { useCallback, useEffect, useRef, useState } from 'react';
import type { CompartmentRow, DeviceApi, SensorEvent, StationInfo, UnlockCommand } from '../device/types';
import {
  initialLockerState,
  PENDING_COMMAND_WINDOW_MS,
  reduce,
  type LockerEvent,
  type LockerInput,
  type LockerState,
} from './engine';

/** Wait before re-sending a sensor report that failed. */
export const REPORT_RETRY_MS = 2000;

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
  /** Bumped on every (re)mount so loops started by an earlier mount stop themselves. */
  const generation = useRef(0);
  const seenCommands = useRef(new Set<string>());
  const channelOk = useRef(false);
  const healthyRef = useRef(healthy);
  /**
   * Per-compartment outbox: reports go out one at a time, in order, and a failed report is
   * retried before anything queued behind it — the server evaluates door_close against
   * has_parcel, so parcel_in must land first.
   */
  const outbox = useRef(new Map<string, SensorEvent[]>());
  const flushing = useRef(new Set<string>());
  // `run` and `flush` call each other; keep `run` in a ref so both stay stable.
  const runRef = useRef<(event: LockerEvent) => void>(() => {});

  const flush = useCallback(
    async (compartmentId: string) => {
      if (flushing.current.has(compartmentId)) return;
      flushing.current.add(compartmentId);
      const gen = generation.current;
      const sleep = (ms: number) =>
        new Promise<void>((resolve) => {
          const timer = setTimeout(() => {
            timers.current.delete(timer);
            resolve();
          }, ms);
          timers.current.add(timer);
        });
      try {
        for (;;) {
          if (!alive.current || gen !== generation.current) return;
          const queue = outbox.current.get(compartmentId);
          const next = queue?.[0];
          if (!queue || next === undefined) return;
          try {
            await api.report(compartmentId, next);
            queue.shift();
          } catch (error) {
            if (!alive.current || gen !== generation.current) return;
            runRef.current({
              type: 'report_failed',
              compartmentId,
              event: next,
              message: error instanceof Error ? error.message : String(error),
              now: Date.now(),
            });
            await sleep(REPORT_RETRY_MS);
          }
        }
      } finally {
        if (gen === generation.current) flushing.current.delete(compartmentId);
      }
    },
    [api],
  );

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
          const queue = outbox.current.get(effect.compartmentId) ?? [];
          queue.push(effect.event);
          outbox.current.set(effect.compartmentId, queue);
          void flush(effect.compartmentId);
        } else {
          const timer = setTimeout(() => {
            timers.current.delete(timer);
            runRef.current({ ...effect.event, now: Date.now() });
          }, effect.afterMs);
          timers.current.add(timer);
        }
      }
    },
    [flush],
  );
  runRef.current = run;

  const applyCommand = useCallback(
    (command: UnlockCommand) => {
      if (seenCommands.current.has(command.id)) return;
      seenCommands.current.add(command.id);
      run({ type: 'unlock_command', command, now: Date.now() });
    },
    [run],
  );

  const applyRemote = useCallback(
    (row: CompartmentRow) => {
      // while our own reports for this compartment are still queued, local state is ahead of the server
      if ((outbox.current.get(row.id)?.length ?? 0) > 0) return;
      run({ type: 'remote_update', row, now: Date.now() });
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
    generation.current += 1;
    flushing.current.clear();
    syncConnection();
    outbox.current.forEach((_, id) => void flush(id));

    const pending = timers.current;
    const unsubscribe = api.subscribe(initial.station.id, {
      onCommand: applyCommand,
      onCompartment: applyRemote,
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
  }, [api, initial.station.id, run, flush, applyCommand, applyRemote, syncConnection]);

  const dispatch = useCallback((input: LockerInput) => run({ ...input, now: Date.now() } as LockerEvent), [run]);

  return { state, dispatch };
}
