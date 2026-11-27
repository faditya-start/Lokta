import { compartmentTone, type AdminCompartment, type CompartmentTone } from '@lokta/shared';
import { copy } from '../../copy';

// same legend as the simulator (PRD SIM-2)
const TONE_CLASS: Record<CompartmentTone, string> = {
  available: 'bg-slate-200 text-slate-700',
  reserved: 'bg-amber-200 text-amber-900',
  occupied: 'bg-sky-500 text-white',
  overdue: 'bg-rose-300 text-rose-950',
  open: 'bg-emerald-500 text-white',
  maintenance: 'bg-red-500 text-white',
};

type Props = { compartments: AdminCompartment[]; selectedId: string | null; onSelect: (id: string) => void };

export function CompartmentGrid({ compartments, selectedId, onSelect }: Props) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
      {compartments.map((c) => {
        const tone = compartmentTone(c);
        return (
          <button
            key={c.id}
            aria-label={copy.admin.detail.gridLabel(c.number, copy.admin.tone[tone])}
            aria-pressed={selectedId === c.id}
            onClick={() => onSelect(c.id)}
            className={`flex h-16 flex-col items-center justify-center rounded-lg font-bold ${TONE_CLASS[tone]} ${
              selectedId === c.id ? 'ring-4 ring-navy' : ''
            }`}
          >
            <span>#{c.number}</span>
            <span className="text-xs font-medium">{c.size}</span>
          </button>
        );
      })}
    </div>
  );
}
