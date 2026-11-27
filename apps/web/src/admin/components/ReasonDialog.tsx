import { useState, type FormEvent } from 'react';
import { copy } from '../../copy';
import { adminError } from '../format';

type Props = {
  title: string;
  /** Shown above the field, e.g. what the action will do to a parcel. */
  warning?: string;
  label?: string;
  confirmLabel?: string;
  /** Optional text (a note) instead of a required reason. */
  optional?: boolean;
  onConfirm: (text: string) => Promise<void>;
  onCancel: () => void;
};

/** A modal asking for a reason (or an optional note) before an admin action; server errors stay inside it. */
export function ReasonDialog({ title, warning, label = copy.admin.dialog.reason, confirmLabel = copy.admin.dialog.save,
                               optional = false, onConfirm, onCancel }: Props) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = optional || text.trim().length > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
    } catch (err) {
      setError(adminError(err));
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 px-4">
      <form role="dialog" aria-modal="true" aria-label={title} onSubmit={submit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-navy">{title}</h2>
        {warning && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{warning}</p>}
        <label className="block text-sm font-medium text-slate-700">
          {label}
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-navy focus:outline-none" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 font-semibold text-navy">
            {copy.admin.dialog.cancel}
          </button>
          <button type="submit" disabled={!ready || busy}
                  className="rounded-full bg-navy px-5 py-2 font-semibold text-white disabled:opacity-40">
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
