import { motion } from 'framer-motion';
import { copy } from '../copy';
import { DOOR_ANIMATION_MS, type CompartmentView } from '../simulator/engine';

type Props = {
  compartment: CompartmentView;
  onParcel: (id: string, present: boolean) => void;
  onClose: (id: string) => void;
  /** Offline: sensor reports could not reach the server, so the controls are locked. */
  disabled?: boolean;
};

const HEIGHT: Record<CompartmentView['size'], string> = { S: 'h-20', M: 'h-36', L: 'h-52' };

function ledClass(c: CompartmentView): string {
  if (c.phase !== 'locked') return 'bg-emerald-400 shadow-[0_0_8px_2px] shadow-emerald-400/70';
  if (c.status === 'maintenance') return 'bg-red-500';
  if (c.has_parcel) return 'bg-sky-400';
  if (c.status === 'reserved') return 'bg-amber-400';
  return 'bg-slate-400';
}

export function CompartmentDoor({ compartment: c, onParcel, onClose, disabled = false }: Props) {
  const open = c.phase === 'open';
  return (
    <div
      role="group"
      aria-label={`Loker #${c.number}`}
      className={`relative ${HEIGHT[c.size]} rounded-md bg-slate-950/80 [perspective:800px]`}
    >
      {/* compartment interior */}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-1.5">
        {/* parcel sits at the bottom, out of the buttons' way, so toggling it never shifts them */}
        {c.has_parcel && (
          <div aria-hidden className="absolute bottom-1.5 left-1/2 h-6 w-9 -translate-x-1/2 rounded-sm bg-amber-700 shadow-inner ring-2 ring-amber-900/60" />
        )}
        {open && (
          <div className="relative z-10 flex flex-col gap-1">
            <button
              aria-label={`${c.has_parcel ? copy.controls.parcelOut : copy.controls.parcelIn} loker #${c.number}`}
              onClick={() => onParcel(c.id, !c.has_parcel)}
              disabled={disabled}
              className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-navy disabled:opacity-50"
            >
              {c.has_parcel ? copy.controls.parcelOut : copy.controls.parcelIn}
            </button>
            <button
              aria-label={`${copy.controls.close} loker #${c.number}`}
              onClick={() => onClose(c.id)}
              disabled={disabled}
              className="rounded-full bg-navy px-2 py-0.5 text-[11px] font-semibold text-white disabled:opacity-50"
            >
              {copy.controls.close}
            </button>
          </div>
        )}
      </div>

      {/* the door */}
      <motion.div
        initial={false}
        animate={{ rotateY: c.phase === 'locked' ? 0 : -75 }}
        transition={{ duration: DOOR_ANIMATION_MS / 1000, ease: 'easeOut' }}
        style={{ transformOrigin: 'left center', pointerEvents: open ? 'none' : 'auto' }}
        className="absolute inset-0 flex items-start justify-between rounded-md border border-sky-200/60 bg-gradient-to-br from-sky-300 to-sky-500 p-1.5 shadow-md"
      >
        <span className="text-sm font-bold text-navy">{c.number}</span>
        <span aria-hidden className={`mt-1 h-2 w-2 rounded-full ${ledClass(c)}`} />
        <span aria-hidden className="absolute right-1.5 top-1/2 h-6 w-1 -translate-y-1/2 rounded bg-slate-800" />
      </motion.div>
    </div>
  );
}
