import type { AdminAnomaly, AdminCompartment, AdminStation, AdminSummary, CompartmentSize, OrderStatus, OrderTracking, StationStats } from '@lokta/shared';

export type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  avatar_url: string | null;
  language: 'id' | 'en';
  role: 'customer' | 'courier' | 'admin' | 'device';
};

export type StationOption = StationStats & { name: string; type: string; availableTotal: number };

export type Quote = { base_price: number; service_fee: number; discount: number; total: number; promo_valid: boolean };

export type OrderSummary = {
  id: string;
  code: string;
  status: OrderStatus;
  size: CompartmentSize;
  shop_name: string | null;
  package_ref: string | null;
  total: number;
  reserved_until: string | null;
  ready_at: string | null;
  created_at: string;
  station: { id: string; name: string };
  compartment: { number: number } | null;
};

export type OrderItem = { name: string; price: number; qty: number };

export type OrderDetail = OrderSummary & {
  items: OrderItem[];
  base_price: number;
  service_fee: number;
  discount: number;
  access_version: number;
  paid_at: string | null;
  picked_up_at: string | null;
};

export type OrderEvent = {
  id: number;
  status: OrderStatus;
  description: string | null;
  location: string | null;
  created_at: string;
};

export type AccessState = {
  status: OrderStatus;
  window_end: string | null;
  overdue: boolean;
  blocks_due: number;
  amount_due: number;
  access_version: number;
};

export type AccessToken = { token: string; qr: string; expires_at: string; access_version: number };

export type VerifyPinResult =
  | { ok: true; ticket: string; expires_at: string }
  | { ok: false; error: 'invalid_pin'; attempts_left: number }
  | { ok: false; error: 'pin_locked'; locked_until: string }
  | { ok: false; error: 'pin_not_set' };

export type PaymentMethod = 'lokta_credit' | 'dana' | 'gopay' | 'shopeepay';

export type UnlockResult =
  | {
      status: 'unlocking';
      command_id: string;
      order_id: string;
      compartment_number: number;
      /** Couriers, after a live kiosk code: reuse at this station instead of a fresh code (10 min). */
      ticket?: string;
      ticket_expires_at?: string;
    }
  | { status: 'choose_order'; orders: { id: string; code: string; compartment_number: number; size: CompartmentSize }[] };

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

export type CourierTask = Omit<OrderSummary, 'station'> & {
  station: { id: string; name: string; lat: number; lng: number };
  courier_id: string | null;
};

export type ProblemKind = 'compartment_broken' | 'parcel_too_big';

export type ProblemResult =
  | { status: 'moved'; compartment_number: number; size: CompartmentSize; previous_number: number }
  | { status: 'no_replacement' };

export type CreateOrderInput = {
  stationId: string;
  size: CompartmentSize;
  packageRef: string;
  pickupWindow?: [string, string];
  promo?: string;
};

/** Error with a machine code: a backend P0001 code, or 'network' | 'invalid_credentials' | 'email_taken'. */
export class LoktaApiError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'LoktaApiError';
    this.code = code;
  }
}

export type UserHandlers = {
  onOrderChange(orderId: string): void;
  onNotification(notification: AppNotification): void;
};

export interface LoktaApi {
  signIn(email: string, password: string): Promise<void>;
  signUp(input: { fullName: string; email: string; phone: string; password: string }): Promise<void>;
  signOut(): Promise<void>;
  currentUserId(): Promise<string | null>;
  onAuthChange(callback: (userId: string | null) => void): () => void;

  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'address' | 'language'>>): Promise<void>;
  getBalance(): Promise<number>;
  topUp(amount: number): Promise<number>;
  verifyPin(pin: string): Promise<VerifyPinResult>;
  setPin(pin: string, ticket?: string): Promise<void>;

  stationOptions(size: CompartmentSize): Promise<StationOption[]>;
  quote(size: CompartmentSize, promo?: string): Promise<Quote>;
  createOrder(input: CreateOrderInput): Promise<OrderSummary>;
  payOrder(orderId: string, method: PaymentMethod, ticket?: string): Promise<void>;
  cancelOrder(orderId: string): Promise<void>;
  /** Newest first. */
  listOrders(): Promise<OrderSummary[]>;
  getOrder(id: string): Promise<OrderDetail>;
  /** Oldest first. */
  orderEvents(id: string): Promise<OrderEvent[]>;

  accessState(orderId: string): Promise<AccessState>;
  issueAccessToken(orderId: string): Promise<AccessToken>;
  payOverdue(orderId: string, method: PaymentMethod, ticket?: string): Promise<{ amount: number; window_end: string; access_version: number }>;
  /** `ticket`: a courier's station ticket from an earlier open here, accepted when the code has rotated. */
  requestUnlock(stationId: string, code: string, orderId?: string, ticket?: string): Promise<UnlockResult>;

  /** Newest first, at most 100. */
  listNotifications(): Promise<AppNotification[]>;
  markNotificationRead(id: string): Promise<void>;
  subscribeUser(userId: string, handlers: UserHandlers): () => void;

  // ---------- courier ----------
  /** Drop-off work visible to this courier (theirs or unclaimed), oldest first. */
  courierTasks(): Promise<CourierTask[]>;
  /** Parcels this courier has put into lockers, newest first. */
  courierHistory(): Promise<OrderSummary[]>;
  courierPickup(orderId: string): Promise<void>;
  reportProblem(orderId: string, kind: ProblemKind, note?: string): Promise<ProblemResult>;
  /** Live tracking (TRK-3/6): route, courier position while in transit, locker temperature once stored. */
  orderTracking(orderId: string): Promise<OrderTracking>;
  /** Live tracking (KUR-5): the courier's latest position. */
  courierUpdateLocation(lat: number, lng: number, accuracy?: number): Promise<void>;

  // ---------- admin (RPCs require role admin) ----------
  adminSummary(): Promise<AdminSummary>;
  adminStations(): Promise<AdminStation[]>;
  adminStationCompartments(stationId: string): Promise<AdminCompartment[]>;
  adminAnomalies(openOnly: boolean): Promise<AdminAnomaly[]>;
  adminUnlock(compartmentId: string, reason: string): Promise<void>;
  adminSetMaintenance(compartmentId: string, on: boolean, reason: string): Promise<void>;
  adminResolveAnomaly(anomalyId: string, note?: string): Promise<void>;
  /** Realtime for admins: any change on these tables (RLS lets admins see every row). */
  subscribeAdmin(onChange: (table: AdminTable) => void): () => void;
}

export type AdminTable = 'anomalies' | 'compartments' | 'stations' | 'orders';
