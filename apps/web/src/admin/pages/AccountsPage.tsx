import type { AdminAccount } from '@lokta/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { copy } from '../../copy';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { adminError } from '../format';
import type { AdminApi } from '../types';

type Role = 'courier' | 'device';
const field = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none';

export function AccountsPage({ api }: { api: AdminApi }) {
  const t = copy.admin.accounts;
  const queryClient = useQueryClient();
  const [role, setRole] = useState<Role>('courier');
  const [adding, setAdding] = useState(false);
  const [toggling, setToggling] = useState<AdminAccount | null>(null);
  const accounts = useQuery({ queryKey: ['admin', 'accounts', role], queryFn: () => api.accounts(role) });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'accounts'] });

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-navy">{copy.admin.nav.accounts}</h1>
        <button onClick={() => setAdding((a) => !a)} className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-white">{t.add}</button>
      </div>
      <div className="flex gap-2">
        {(['courier', 'device'] as const).map((r) => (
          <button key={r} aria-pressed={role === r} onClick={() => setRole(r)}
                  className={`rounded-full px-4 py-1.5 text-sm font-semibold ${role === r ? 'bg-navy text-white' : 'bg-white text-navy'}`}>
            {r === 'courier' ? t.couriers : t.devices}
          </button>
        ))}
      </div>

      {adding && <AccountForm api={api} onCreated={(r) => { setAdding(false); setRole(r); void refresh(); }} />}

      {accounts.error && <p role="alert" className="text-red-600">{adminError(accounts.error)}</p>}
      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-card text-navy">
            <tr>
              {[t.name, t.email, t.phone, ...(role === 'device' ? [t.station] : [t.activeTasks, t.delivered]), t.status, ''].map((h, i) => (
                <th key={i} className="px-4 py-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(accounts.data ?? []).map((a) => (
              <tr key={a.id} aria-label={a.full_name ?? a.email} className="border-t border-slate-100">
                <td className="px-4 py-2 font-semibold">{a.full_name ?? '—'}</td>
                <td className="px-4 py-2">{a.email}</td>
                <td className="px-4 py-2">{a.phone ?? '—'}</td>
                {role === 'device' ? (
                  <td className="px-4 py-2">{a.station_name ?? '—'}</td>
                ) : (
                  <>
                    <td className="px-4 py-2">{a.active_tasks}</td>
                    <td className="px-4 py-2">{a.delivered}</td>
                  </>
                )}
                <td className={`px-4 py-2 ${a.active ? 'text-emerald-600' : 'text-red-600'}`}>{a.active ? t.active : t.inactive}</td>
                <td className="px-4 py-2">
                  <button onClick={() => setToggling(a)} className="rounded-full border border-navy px-3 py-1 text-xs font-semibold text-navy">
                    {a.active ? t.disable : t.enable}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {toggling && (
        <ConfirmDialog
          title={toggling.active ? t.disableTitle : t.enableTitle}
          message={toggling.active ? (toggling.role === 'device' ? t.disableDeviceWarning : t.disableWarning) : t.enableWarning}
          confirmLabel={toggling.active ? t.disable : t.enable}
          onCancel={() => setToggling(null)}
          onConfirm={async () => {
            await api.setAccountActive(toggling.id, !toggling.active);
            setToggling(null);
            await refresh();
          }}
        />
      )}
    </section>
  );
}

function AccountForm({ api, onCreated }: { api: AdminApi; onCreated: (role: Role) => void }) {
  const t = copy.admin.accounts;
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '', role: 'courier' as Role, stationId: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const stations = useQuery({ queryKey: ['admin', 'stations'], queryFn: () => api.stations(), enabled: form.role === 'device' });
  const devices = useQuery({ queryKey: ['admin', 'accounts', 'device'], queryFn: () => api.accounts('device'), enabled: form.role === 'device' });
  const free = (stations.data ?? []).filter((s) => !(devices.data ?? []).some((d) => d.station_id === s.id));
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.email.trim() || !form.password || !form.fullName.trim()) return setError(t.required);
    if (form.password.length < 8) return setError(copy.admin.errors.weak_password!);
    if (form.role === 'device' && !form.stationId) return setError(t.stationRequired);
    setBusy(true);
    setError(null);
    try {
      await api.createAccount({
        email: form.email.trim(), password: form.password, fullName: form.fullName.trim(), phone: form.phone.trim(),
        role: form.role, stationId: form.role === 'device' ? form.stationId : null,
      });
      onCreated(form.role);
    } catch (err) {
      setError(adminError(err));
      setBusy(false);
    }
  }

  return (
    <form aria-label={t.add} onSubmit={submit} className="grid gap-3 rounded-2xl bg-white p-6 shadow-sm sm:grid-cols-2">
      <label className="block text-sm font-medium text-slate-700">{t.email}<input type="email" value={form.email} onChange={set('email')} className={field} /></label>
      <label className="block text-sm font-medium text-slate-700">{t.password}<input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} className={field} /></label>
      <label className="block text-sm font-medium text-slate-700">{t.name}<input value={form.fullName} onChange={set('fullName')} className={field} /></label>
      <label className="block text-sm font-medium text-slate-700">{t.phone}<input value={form.phone} onChange={set('phone')} className={field} /></label>
      <label className="block text-sm font-medium text-slate-700">
        {t.role}
        <select value={form.role} onChange={set('role')} className={field}>
          <option value="courier">{t.couriers}</option>
          <option value="device">{t.devices}</option>
        </select>
      </label>
      {form.role === 'device' && (
        <label className="block text-sm font-medium text-slate-700">
          {t.station}
          <select value={form.stationId} onChange={set('stationId')} className={field}>
            <option value="">{t.pickStation}</option>
            {free.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
      )}
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex justify-end sm:col-span-2">
        <button type="submit" disabled={busy} className="rounded-full bg-navy px-5 py-2 font-semibold text-white disabled:opacity-40">{t.create}</button>
      </div>
    </form>
  );
}
