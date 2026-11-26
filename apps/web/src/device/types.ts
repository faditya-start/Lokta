import type { UserRole } from '@lokta/shared';
import type { AccessErrorCode, CompartmentSize } from '@lokta/shared';

export type CompartmentRow = {
  id: string;
  number: number;
  size: CompartmentSize;
  status: 'available' | 'reserved' | 'occupied' | 'maintenance';
  door_state: 'locked' | 'open';
  has_parcel: boolean;
  temperature_c: number | null;
};

export type UnlockPurpose = 'dropoff' | 'pickup' | 'admin';

export type UnlockCommand = {
  id: string;
  compartment_id: string;
  purpose: UnlockPurpose;
  status: 'pending' | 'executed' | 'failed';
  created_at: string;
};

export type SensorEvent = 'door_open' | 'door_close' | 'parcel_in' | 'parcel_out';

export type NonceInfo = { nonce: string; shortCode: string; expiresAt: string };

export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

export type StationInfo = { id: string; name: string };

export type DeviceErrorCode = 'invalid_credentials' | 'not_device' | 'network' | (string & {});

export class DeviceApiError extends Error {
  readonly code: DeviceErrorCode;
  constructor(code: DeviceErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'DeviceApiError';
    this.code = code;
  }
}

/** Outcome of the kiosk scanning a customer QR (Mode 2). */
export type RedeemResult =
  | { ok: true; orderId: string; compartmentNumber: number }
  | { ok: false; code: AccessErrorCode };

export type DeviceHandlers = {
  onCommand(command: UnlockCommand): void;
  onCompartment(row: CompartmentRow): void;
  onStatus(status: ChannelStatus): void;
};

export interface DeviceApi {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Role of the signed-in account (decides simulator vs admin dashboard); null when signed out. */
  currentRole(): Promise<UserRole | null>;
  loadStation(): Promise<{ station: StationInfo; compartments: CompartmentRow[] }>;
  rotateNonce(): Promise<NonceInfo>;
  heartbeat(batteryPct: number, solarWatt: number): Promise<void>;
  report(compartmentId: string, event: SensorEvent): Promise<void>;
  /** Exchange a customer QR token for an unlock; refusals come back as `{ ok: false, code }`. */
  redeemToken(token: string): Promise<RedeemResult>;
  /** Pending commands created within the last `windowMs`, oldest first. */
  recentPendingCommands(stationId: string, windowMs: number): Promise<UnlockCommand[]>;
  subscribe(stationId: string, handlers: DeviceHandlers): () => void;
  /** Called when the session ends (sign-out elsewhere, revoked or expired refresh token). */
  onSignedOut(callback: () => void): () => void;
}
