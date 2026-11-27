import { STATION_TYPES, type AdminStation } from '@lokta/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { copy } from '../../copy';
import { adminError } from '../format';
import type { AdminApi } from '../types';

type Props = { api: AdminApi; station: AdminStation | null; onDone: (stationId: string) => void; onCancel: () => void };

const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none';

/** Create or edit a station; the same checks as admin_upsert_station run here first. */
export function StationFormPage({ api, station, onDone, onCancel }: Props) {
  const t = copy.admin.stationForm;
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    name: station?.name ?? '',
    type: station?.type ?? 'mrt',
    address: station?.address ?? '',
    lat: station ? String(station.lat) : '',
    lng: station ? String(station.lng) : '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const lat = Number(form.lat.replace(',', '.'));
    const lng = Number(form.lng.replace(',', '.'));
    if (!form.name.trim()) return setError(t.nameRequired);
    if (form.lat.trim() === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) return setError(t.latRange);
    if (form.lng.trim() === '' || !Number.isFinite(lng) || lng < -180 || lng > 180) return setError(t.lngRange);
    setBusy(true);
    setError(null);
    try {
      const id = await api.upsertStation({
        id: station?.id ?? null, name: form.name.trim(), type: form.type, address: form.address.trim() || null, lat, lng,
      });
      await Promise.all(['stations', 'summary'].map((k) => queryClient.invalidateQueries({ queryKey: ['admin', k] })));
      onDone(id);
    } catch (err) {
      setError(adminError(err));
      setBusy(false);
    }
  }

  return (
    <section className="max-w-lg space-y-4">
      <h1 className="text-2xl font-bold text-navy">{station ? t.titleEdit : t.titleNew}</h1>
      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 shadow-sm">
        <label className="block text-sm font-medium text-slate-700">{t.name}<input value={form.name} onChange={set('name')} className={field} /></label>
        <label className="block text-sm font-medium text-slate-700">
          {t.type}
          <select value={form.type} onChange={set('type')} className={field}>
            {STATION_TYPES.map((v) => <option key={v} value={v}>{t.types[v]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700">{t.address}<input value={form.address} onChange={set('address')} className={field} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-slate-700">{t.lat}<input inputMode="decimal" value={form.lat} onChange={set('lat')} className={field} /></label>
          <label className="block text-sm font-medium text-slate-700">{t.lng}<input inputMode="decimal" value={form.lng} onChange={set('lng')} className={field} /></label>
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 font-semibold text-navy">{copy.admin.dialog.cancel}</button>
          <button type="submit" disabled={busy} className="rounded-full bg-navy px-5 py-2 font-semibold text-white disabled:opacity-40">{t.save}</button>
        </div>
      </form>
    </section>
  );
}
