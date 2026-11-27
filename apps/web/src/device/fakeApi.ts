import type { UserRole } from '@lokta/shared';
import type {
  ChannelStatus,
  CompartmentRow,
  DeviceApi,
  DeviceHandlers,
  NonceInfo,
  RedeemResult,
  SensorEvent,
  StationInfo,
  UnlockCommand,
} from './types';
import { DeviceApiError } from './types';

type Method = keyof DeviceApi;

/** In-memory DeviceApi for tests and offline UI work. */
export class FakeDeviceApi implements DeviceApi {
  station: StationInfo = { id: '6f1c2a40-0000-4000-8000-000000000001', name: 'MRT Fatmawati' };
  compartments: CompartmentRow[] = [];
  role: UserRole = 'device';
  pending: UnlockCommand[] = [];
  /** Queued answers for redeemToken; empty → success for compartment #1. */
  redeemResults: RedeemResult[] = [];
  calls: { method: Method; args: unknown[] }[] = [];

  private nonceCounter = 0;
  private failures = new Map<Method, Error[]>();
  private subscribers = new Set<DeviceHandlers>();
  private signedOutListeners = new Set<() => void>();

  get subscriberCount() {
    return this.subscribers.size;
  }

  failNext(method: Method, error: Error = new DeviceApiError('network')) {
    const list = this.failures.get(method) ?? [];
    list.push(error);
    this.failures.set(method, list);
  }

  emitCommand(command: UnlockCommand) {
    this.subscribers.forEach((h) => h.onCommand(command));
  }

  emitCompartment(row: CompartmentRow) {
    this.subscribers.forEach((h) => h.onCompartment(row));
  }

  emitStatus(status: ChannelStatus) {
    this.subscribers.forEach((h) => h.onStatus(status));
  }

  emitSignedOut() {
    this.signedOutListeners.forEach((cb) => cb());
  }

  private async record(method: Method, args: unknown[]) {
    this.calls.push({ method, args });
    const error = this.failures.get(method)?.shift();
    if (error) throw error;
  }

  async signIn(email: string, password: string) {
    await this.record('signIn', [email, password]);
  }

  async signOut() {
    await this.record('signOut', []);
  }

  async currentRole() {
    await this.record('currentRole', []);
    return this.role;
  }

  async loadStation() {
    await this.record('loadStation', []);
    if (this.role !== 'device') throw new DeviceApiError('not_device');
    return { station: this.station, compartments: this.compartments };
  }

  async rotateNonce(): Promise<NonceInfo> {
    this.nonceCounter += 1;
    const n = this.nonceCounter;
    try {
      await this.record('rotateNonce', []);
    } catch (e) {
      this.nonceCounter -= 1;
      throw e;
    }
    return { nonce: `n${n}`, shortCode: `CODE${String(n).padStart(2, '0')}`.slice(0, 6), expiresAt: '' };
  }

  async heartbeat(batteryPct: number, solarWatt: number) {
    await this.record('heartbeat', [batteryPct, solarWatt]);
  }

  async report(compartmentId: string, event: SensorEvent) {
    await this.record('report', [compartmentId, event]);
  }

  async redeemToken(token: string): Promise<RedeemResult> {
    await this.record('redeemToken', [token]);
    return this.redeemResults.shift() ?? { ok: true, orderId: 'o1', compartmentNumber: 1 };
  }

  async recentPendingCommands(stationId: string, windowMs: number) {
    await this.record('recentPendingCommands', [stationId, windowMs]);
    return this.pending;
  }

  subscribe(stationId: string, handlers: DeviceHandlers) {
    this.calls.push({ method: 'subscribe', args: [stationId] });
    this.subscribers.add(handlers);
    return () => {
      this.subscribers.delete(handlers);
    };
  }

  onSignedOut(callback: () => void) {
    this.signedOutListeners.add(callback);
    return () => {
      this.signedOutListeners.delete(callback);
    };
  }
}
