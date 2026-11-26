import { COMPARTMENT_SIZES, type CompartmentSize } from '@lokta/shared';
import { useState, type FormEvent } from 'react';
import { copy } from '../../copy';
import { adminError } from '../format';
import type { AdminApi } from '../types';

type Props = { api: AdminApi; stationId: string; onAdded: (message: string) => void; onCancel: () => void };

const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none';

export function AddCompartmentsDialog({ api, stationId, onAdded, onCancel }: Props) {
  const t = copy.admin.compartmentsForm;
  const [size, setSize] = useState<CompartmentSize>('S');
  const [count, setCount] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(count);
    if (!Number.isInteger(n) || n < 1 || n > 20) return setError(t.countRange);
    setBusy(true);
    setError(null);
    try {
      const first = await api.addCompartments(stationId, size, n);
      onAdded(t.added(first, first + n - 1));
    } catch (err) {
      setError(adminError(err));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 px-4">
      <form role="dialog" aria-modal="true" aria-label={t.title} onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-navy">{t.title}</h2>
        <label className="block text-sm font-medium text-slate-700">
          {t.size}
          <select value={size} onChange={(e) => setSize(e.target.value as CompartmentSize)} className={field}>
            {COMPARTMENT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">
          {t.count}
          <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className={field} />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 font-semibold text-navy">{copy.admin.dialog.cancel}</button>
          <button type="submit" disabled={busy} className="rounded-full bg-navy px-5 py-2 font-semibold text-white disabled:opacity-40">{t.submit}</button>
        </div>
      </form>
    </div>
  );
}
