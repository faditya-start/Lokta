import { useState } from 'react';
import { copy } from '../../copy';
import { adminError } from '../format';

type Props = { title: string; message: string; confirmLabel: string; onConfirm: () => Promise<void>; onCancel: () => void };

export function ConfirmDialog({ title, message, confirmLabel, onConfirm, onCancel }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 px-4">
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="text-lg font-bold text-navy">{title}</h2>
        <p className="text-slate-700">{message}</p>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-full px-4 py-2 font-semibold text-navy">{copy.admin.dialog.cancel}</button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm();
              } catch (e) {
                setError(adminError(e));
                setBusy(false);
              }
            }}
            className="rounded-full bg-navy px-5 py-2 font-semibold text-white disabled:opacity-40"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
