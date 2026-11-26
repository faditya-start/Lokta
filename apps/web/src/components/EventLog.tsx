import { copy } from '../copy';
import type { LogEntry } from '../simulator/engine';

const pad = (n: number) => String(n).padStart(2, '0');
const time = (at: number) => {
  const d = new Date(at);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};
const COLOR: Record<LogEntry['level'], string> = { info: 'text-slate-200', warn: 'text-amber-300', error: 'text-red-400' };

export function EventLog({ entries }: { entries: LogEntry[] }) {
  return (
    <section aria-label={copy.log.title} className="rounded-2xl bg-slate-900 p-3">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">{copy.log.title}</h2>
      <ol className="max-h-48 space-y-0.5 overflow-y-auto font-mono text-xs">
        {entries.map((e, i) => (
          <li key={`${e.at}-${i}`} className={COLOR[e.level]}>
            <span className="text-slate-500">{time(e.at)}</span> — {e.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
