export type ChannelLike = {
  postMessage(message: unknown): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  close(): void;
};

type Msg = { t: 'who' } | { t: 'here' };

const defaultOpen = (name: string): ChannelLike => new BroadcastChannel(name) as unknown as ChannelLike;

/**
 * Ensures only one browser tab drives a given station: two tabs would each rotate the nonce
 * and invalidate the other's QR. The first tab to claim becomes leader and answers later probes.
 */
export async function claimStationTab(
  stationId: string,
  open: (name: string) => ChannelLike = defaultOpen,
  waitMs = 300,
): Promise<{ leader: boolean; release(): void }> {
  const channel = open(`lokta-station-${stationId}`);
  let someoneElse = false;

  channel.onmessage = (e) => {
    if ((e.data as Msg)?.t === 'here') someoneElse = true;
  };
  channel.postMessage({ t: 'who' } satisfies Msg);
  await new Promise((resolve) => setTimeout(resolve, waitMs));

  if (someoneElse) {
    channel.close();
    return { leader: false, release() {} };
  }

  channel.onmessage = (e) => {
    if ((e.data as Msg)?.t === 'who') channel.postMessage({ t: 'here' } satisfies Msg);
  };
  return {
    leader: true,
    release() {
      channel.onmessage = null;
      channel.close();
    },
  };
}
