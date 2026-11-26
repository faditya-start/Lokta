import { ORDER_STATUS_LABEL, storedFor, type AdminCompartment } from '@lokta/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { copy } from '../../copy';
import { AddCompartmentsDialog } from '../components/AddCompartmentsDialog';
import { CompartmentGrid } from '../components/CompartmentGrid';
import { ReasonDialog } from '../components/ReasonDialog';
import { UnlockDialog } from '../components/UnlockDialog';
import { adminError, celsius, dateTime } from '../format';
import type { AdminApi } from '../types';

type Props = { api: AdminApi; stationId: string; onBack: () => void; onEdit: () => void };
type Dialog = { kind: 'unlock' } | { kind: 'maintenance'; on: boolean } | { kind: 'add' } | null;

export function StationDetailPage({ api, stationId, onBack, onEdit }: Props) {
  const t = copy.admin.detail;
  const queryClient = useQueryClient();
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => api.stations() });
  const compartments = useQuery({ queryKey: ['admin', 'compartments', stationId], queryFn: () => api.stationCompartments(stationId) });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const station = stations.data?.find((s) => s.id === stationId);
  const selected = compartments.data?.find((c) => c.id === selectedId) ?? null;

  async function done() {
    setDialog(null);
    await Promise.all(
      ['compartments', 'stations', 'summary'].map((k) => queryClient.invalidateQueries({ queryKey: ['admin', k] })),
    );
  }

  return (
    <section className="space-y-4">
      <button onClick={onBack} className="text-sm font-semibold text-navy">← {t.back}</button>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy">{station?.name ?? '…'}</h1>
        <div className="flex gap-2">
          <button onClick={onEdit} className="rounded-full border border-navy px-4 py-2 text-sm font-semibold text-navy">
            {copy.admin.stationForm.edit}
          </button>
          <button onClick={() => setDialog({ kind: 'add' })} className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">
            {copy.admin.compartmentsForm.add}
          </button>
        </div>
      </div>
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {compartments.error && <p role="alert" className="text-red-600">{adminError(compartments.error)}</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <CompartmentGrid compartments={compartments.data ?? []} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        {selected ? (
          <CompartmentPanel
            api={api}
            compartment={selected}
            onUnlock={() => setDialog({ kind: 'unlock' })}
            onMaintenance={(on) => setDialog({ kind: 'maintenance', on })}
          />
        ) : (
          <p className="rounded-2xl bg-white p-4 text-slate-500 shadow-sm">{t.pick}</p>
        )}
      </div>

      {dialog?.kind === 'unlock' && selected && (
        <UnlockDialog
          compartment={selected}
          onCancel={() => setDialog(null)}
          onConfirm={async (reason) => {
            await api.unlock(selected.id, reason);
            await done();
          }}
        />
      )}
      {dialog?.kind === 'add' && (
        <AddCompartmentsDialog
          api={api}
          stationId={stationId}
          onCancel={() => setDialog(null)}
          onAdded={(message) => {
            setNotice(message);
            void done();
          }}
        />
      )}
      {dialog?.kind === 'maintenance' && selected && (
        <ReasonDialog
          title={t.maintenanceTitle(selected.number, dialog.on)}
          onCancel={() => setDialog(null)}
          onConfirm={async (reason) => {
            await api.setMaintenance(selected.id, dialog.on, reason);
            await done();
          }}
        />
      )}
    </section>
  );
}

type PanelProps = {
  api: AdminApi;
  compartment: AdminCompartment;
  onUnlock: () => void;
  onMaintenance: (on: boolean) => void;
};

function CompartmentPanel({ api, compartment: c, onUnlock, onMaintenance }: PanelProps) {
  const t = copy.admin.detail;
  const events = useQuery({ queryKey: ['admin', 'compartments', 'events', c.id], queryFn: () => api.compartmentEvents(c.id) });
  const stored = storedFor(c.ready_at, new Date());
  const row = (label: string, value: ReactNode) => (
    <div className="flex justify-between gap-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );

  return (
    <section aria-label={t.locker(c.number)} className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-bold text-navy">{t.locker(c.number)}</h2>
      <dl className="space-y-1 text-sm">
        {row(t.size, c.size)}
        {row(t.status, copy.admin.tone[c.status === 'maintenance' ? 'maintenance' : c.status])}
        {row(t.door, c.door_state === 'open' ? t.doorOpen : t.doorLocked)}
        {row(t.temp, celsius(c.temperature_c))}
        {c.order_code &&
          row(
            t.order,
            <span>
              {c.order_code} · {c.order_status ? ORDER_STATUS_LABEL[c.order_status].id : ''}
              {c.customer_name && <span className="block text-slate-500">{c.customer_name}</span>}
              {stored && <span className="block text-slate-500">{t.stored(stored.hours, stored.minutes)}</span>}
            </span>,
          )}
      </dl>
      <div className="flex flex-wrap gap-2">
        <button onClick={onUnlock} className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">{t.unlock}</button>
        {c.status === 'maintenance' ? (
          <button onClick={() => onMaintenance(false)} className="rounded-full border border-navy px-4 py-2 text-sm font-semibold text-navy">
            {t.endMaintenance}
          </button>
        ) : (
          <button onClick={() => onMaintenance(true)} className="rounded-full border border-red-500 px-4 py-2 text-sm font-semibold text-red-600">
            {t.setMaintenance}
          </button>
        )}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold text-navy">{t.events}</h3>
        <ul aria-label={t.events} className="space-y-1 text-sm">
          {(events.data ?? []).map((e) => (
            <li key={e.id} className="flex justify-between">
              <span>{copy.admin.event[e.type] ?? e.type}</span>
              <span className="text-slate-500">{dateTime(e.created_at)}</span>
            </li>
          ))}
          {events.isSuccess && events.data.length === 0 && <li className="text-slate-500">{t.noEvents}</li>}
        </ul>
      </div>
    </section>
  );
}
