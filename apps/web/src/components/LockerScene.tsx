import type { CompartmentView } from '../simulator/engine';
import { CompartmentDoor } from './CompartmentDoor';

type Props = {
  compartments: Record<string, CompartmentView>;
  order: string[];
  onParcel: (id: string, present: boolean) => void;
  onClose: (id: string) => void;
  columns?: number;
  disabled?: boolean;
};

const UNITS: Record<CompartmentView['size'], number> = { S: 1, M: 2, L: 3 };

/** Splits compartments (in number order) into columns of roughly equal height. */
function toColumns(items: CompartmentView[], columns: number): CompartmentView[][] {
  const total = items.reduce((sum, c) => sum + UNITS[c.size], 0);
  const target = Math.ceil(total / columns);
  const result: CompartmentView[][] = [[]];
  let height = 0;
  for (const c of items) {
    if (height + UNITS[c.size] > target && result.length < columns && result[result.length - 1]!.length > 0) {
      result.push([]);
      height = 0;
    }
    result[result.length - 1]!.push(c);
    height += UNITS[c.size];
  }
  return result;
}

export function LockerScene({ compartments, order, onParcel, onClose, columns = 4, disabled = false }: Props) {
  const cols = toColumns(order.map((id) => compartments[id]!), columns);
  return (
    <section aria-label="Unit loker" className="relative rounded-3xl bg-slate-800 p-3 pt-6 shadow-xl">
      {/* solar roof */}
      <div aria-hidden className="absolute -top-3 left-2 right-2 h-4 rounded-sm bg-gradient-to-r from-indigo-900 via-sky-900 to-indigo-900 ring-1 ring-sky-400/40" />
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cols.length}, minmax(0, 1fr))` }}>
        {cols.map((col, i) => (
          <div key={i} className="flex flex-col gap-2">
            {col.map((c) => (
              <CompartmentDoor key={c.id} compartment={c} onParcel={onParcel} onClose={onClose} disabled={disabled} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
