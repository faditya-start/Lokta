import type { ChannelLike } from './tabGuard';

/** In-memory BroadcastChannel stand-in: messages go to every other channel with the same name. */
export function makeBus() {
  const channels = new Map<string, Set<ChannelLike>>();
  const open = (name: string): ChannelLike => {
    const set = channels.get(name) ?? new Set<ChannelLike>();
    channels.set(name, set);
    const ch: ChannelLike = {
      onmessage: null,
      postMessage(data: unknown) {
        for (const other of set) if (other !== ch) queueMicrotask(() => other.onmessage?.({ data }));
      },
      close() {
        set.delete(ch);
      },
    };
    set.add(ch);
    return ch;
  };
  return { open };
}
