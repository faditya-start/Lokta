import type { LoktaClient } from '../lib/supabase';
import { simulatorClientOptions } from '../lib/supabase';
import { createSupabaseDeviceApi, RECONNECT_MS } from './supabaseApi';
import type { ChannelStatus, DeviceHandlers } from './types';

type StubChannel = {
  topic: string;
  handlers: { type: string; cb: (payload: unknown) => void }[];
  statusCb: ((status: string) => void) | null;
  on(type: string, filter: unknown, cb: (payload: unknown) => void): StubChannel;
  subscribe(cb: (status: string) => void): StubChannel;
  system(payload: unknown): void;
};

function stubClient() {
  const channels: StubChannel[] = [];
  let authCb: ((event: string) => void) | null = null;
  const client = {
    auth: {
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn((cb: (event: string) => void) => {
        authCb = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
    channel: vi.fn((topic: string) => {
      const ch: StubChannel = {
        topic,
        handlers: [],
        statusCb: null,
        on(type, _filter, cb) {
          this.handlers.push({ type, cb });
          return this;
        },
        subscribe(cb) {
          this.statusCb = cb;
          return this;
        },
        system(payload) {
          this.handlers.filter((h) => h.type === 'system').forEach((h) => h.cb(payload));
        },
      };
      channels.push(ch);
      return ch;
    }),
    // like realtime-js: removing a channel ends with a CLOSED callback
    removeChannel: vi.fn(async (ch: StubChannel) => {
      ch.statusCb?.('CLOSED');
      return 'ok';
    }),
  };
  return { client: client as unknown as LoktaClient, raw: client, channels, signOutEvent: () => authCb?.('SIGNED_OUT') };
}

function recorder() {
  const statuses: ChannelStatus[] = [];
  const handlers: DeviceHandlers = { onCommand: () => {}, onCompartment: () => {}, onStatus: (s) => statuses.push(s) };
  return { statuses, handlers };
}

const CDC_OK = { extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' };

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('reports SUBSCRIBED only after the postgres_changes ack', () => {
  const { client, channels } = stubClient();
  const { statuses, handlers } = recorder();
  createSupabaseDeviceApi(client).subscribe('st', handlers);
  channels[0]!.statusCb!('SUBSCRIBED');
  expect(statuses).toEqual([]);
  channels[0]!.system(CDC_OK);
  expect(statuses).toEqual(['SUBSCRIBED']);
});

it('gives every subscription its own topic and ignores callbacks after unsubscribe', () => {
  const { client, channels } = stubClient();
  const api = createSupabaseDeviceApi(client);
  const first = recorder();
  const off = api.subscribe('st', first.handlers);
  off(); // removeChannel fires CLOSED on the old channel
  const second = recorder();
  api.subscribe('st', second.handlers);
  expect(channels[0]!.topic).not.toBe(channels[1]!.topic);
  expect(first.statuses).toEqual([]);
});

it('recreates the channel after an unexpected CLOSED, after a backoff', async () => {
  const { client, channels, raw } = stubClient();
  const { statuses, handlers } = recorder();
  createSupabaseDeviceApi(client).subscribe('st', handlers);
  channels[0]!.statusCb!('SUBSCRIBED');
  channels[0]!.system(CDC_OK);
  channels[0]!.statusCb!('CLOSED'); // e.g. server closed it after a token expired
  expect(statuses).toEqual(['SUBSCRIBED', 'CLOSED']);
  await vi.advanceTimersByTimeAsync(RECONNECT_MS);
  expect(raw.removeChannel).toHaveBeenCalledWith(channels[0]);
  expect(channels).toHaveLength(2);
  channels[1]!.statusCb!('SUBSCRIBED');
  channels[1]!.system(CDC_OK);
  expect(statuses.at(-1)).toBe('SUBSCRIBED');
});

it('recreates the channel when change capture reports an error', async () => {
  const { client, channels } = stubClient();
  const { statuses, handlers } = recorder();
  createSupabaseDeviceApi(client).subscribe('st', handlers);
  channels[0]!.statusCb!('SUBSCRIBED');
  channels[0]!.system({ extension: 'postgres_changes', status: 'error', message: 'boom' });
  expect(statuses).toEqual(['CHANNEL_ERROR']);
  await vi.advanceTimersByTimeAsync(RECONNECT_MS);
  expect(channels).toHaveLength(2);
});

it('does not reconnect after unsubscribe', async () => {
  const { client, channels } = stubClient();
  const off = createSupabaseDeviceApi(client).subscribe('st', recorder().handlers);
  off();
  await vi.advanceTimersByTimeAsync(RECONNECT_MS * 3);
  expect(channels).toHaveLength(1);
});

it('signs out only this tab', async () => {
  const { client, raw } = stubClient();
  await createSupabaseDeviceApi(client).signOut();
  expect(raw.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
});

it('notifies when the session ends', () => {
  const { client, signOutEvent } = stubClient();
  const cb = vi.fn();
  createSupabaseDeviceApi(client).onSignedOut(cb);
  signOutEvent();
  expect(cb).toHaveBeenCalledOnce();
});

it('keeps each tab session in memory so tabs cannot sign each other out', () => {
  expect(simulatorClientOptions.auth).toMatchObject({ persistSession: false });
});
