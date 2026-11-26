import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { errorCode, errorMessage } from '../../api/errors';
import type { CourierTask, ProblemKind } from '../../api/types';
import { t } from '../../i18n';
import { getApi } from '../../lib/apiInstance';

export type ParcelStatus = 'idle' | 'opening' | 'open' | 'done';

/**
 * One kiosk scan, several drop-offs (PRD KUR-3). The first open with the scanned code returns
 * a station ticket (10 min); every later open sends both, so the kiosk rotating its code does not
 * interrupt the drop-off. Only when both are stale does `qr_expired` ask for a rescan (the list stays).
 * Parcels opened in this session stay listed after they leave the task list as delivered.
 */
export function useStationSession(stationId: string) {
  const queryClient = useQueryClient();
  const [code, setCodeState] = useState<string | null>(null);
  const [needsRescan, setNeedsRescan] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [opened, setOpened] = useState<Record<string, CourierTask>>({});
  const [opening, setOpening] = useState<Record<string, true>>({});
  const [numbers, setNumbers] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  // a ref, not state: two presses in the same frame must not both reach the API
  const inFlight = useRef(new Set<string>());
  // read at call time by open(); never rendered
  const ticket = useRef<string | undefined>(undefined);

  const live = useQuery({ queryKey: ['courierTasks'], queryFn: () => getApi().courierTasks() });
  const here = (live.data ?? []).filter((task) => task.station.id === stationId);
  const tasks = [...here, ...Object.values(opened).filter((o) => !here.some((h) => h.id === o.id))];

  const openedIds = Object.keys(opened);
  const orders = useQueries({
    queries: openedIds.map((id) => ({ queryKey: ['order', id], queryFn: () => getApi().getOrder(id) })),
  });
  const delivered = new Set(
    openedIds.filter((_, i) => {
      const status = orders[i]?.data?.status;
      return status !== undefined && status !== 'awaiting_dropoff' && status !== 'in_transit';
    }),
  );

  function statusOf(orderId: string): ParcelStatus {
    if (opening[orderId]) return 'opening';
    if (delivered.has(orderId)) return 'done';
    if (opened[orderId]) return 'open';
    return 'idle';
  }

  function setCode(scannedStationId: string, value: string) {
    if (scannedStationId !== stationId) {
      setMessage(t('courier.wrong_station'));
      return;
    }
    setCodeState(value);
    setNeedsRescan(false);
    setMessage(null);
  }

  async function open(orderId: string) {
    if (!code || inFlight.current.has(orderId)) return;
    inFlight.current.add(orderId);
    setOpening((o) => ({ ...o, [orderId]: true }));
    setMessage(null);
    try {
      const result = await getApi().requestUnlock(stationId, code, orderId, ticket.current);
      if (result.status === 'unlocking') {
        if (result.ticket) ticket.current = result.ticket;
        const task = tasks.find((x) => x.id === orderId);
        if (task) setOpened((o) => ({ ...o, [orderId]: task }));
        setNumbers((n) => ({ ...n, [orderId]: result.compartment_number }));
      }
    } catch (e) {
      if (errorCode(e) === 'qr_expired') setNeedsRescan(true);
      else setMessage(errorMessage(e));
    } finally {
      inFlight.current.delete(orderId);
      setOpening(({ [orderId]: _, ...rest }) => rest);
    }
  }

  async function report(orderId: string, kind: ProblemKind) {
    try {
      const result = await getApi().reportProblem(orderId, kind);
      if (result.status === 'moved') {
        setNumbers((n) => ({ ...n, [orderId]: result.compartment_number }));
        setOpened(({ [orderId]: _, ...rest }) => rest);
        setNotes((n) => ({ ...n, [orderId]: t('courier.moved', { number: result.compartment_number }) }));
      } else {
        setNotes((n) => ({ ...n, [orderId]: t('courier.no_replacement') }));
      }
    } catch (e) {
      setNotes((n) => ({ ...n, [orderId]: errorMessage(e) }));
    } finally {
      void queryClient.invalidateQueries({ queryKey: ['courierTasks'] });
    }
  }

  const numberOf = (task: CourierTask) => numbers[task.id] ?? task.compartment?.number ?? 0;
  const done = tasks.filter((task) => delivered.has(task.id)).length;

  return {
    code,
    setCode,
    tasks,
    loading: live.isPending,
    loadError: live.error ? errorMessage(live.error) : null,
    statusOf,
    numberOf,
    noteOf: (orderId: string) => notes[orderId] ?? null,
    open,
    report,
    needsRescan,
    message,
    done,
    total: tasks.length,
  };
}
