import type { AdminAnomaly, AdminCompartment, AdminStation, AdminSummary, CompartmentSize, OrderStatus, OrderTracking } from '@lokta/shared';
import {
  LoktaApiError,
  type AccessState,
  type AdminTable,
  type AccessToken,
  type AppNotification,
  type CourierTask,
  type CreateOrderInput,
  type LoktaApi,
  type OrderDetail,
  type OrderEvent,
  type OrderSummary,
  type PaymentMethod,
  type ProblemKind,
  type ProblemResult,
  type Profile,
  type Quote,
  type StationOption,
  type UnlockResult,
  type UserHandlers,
  type VerifyPinResult,
} from './types';

type Method = keyof LoktaApi;

const PRICES: Record<CompartmentSize, number> = { S: 5000, M: 8000, L: 12000 };
const SERVICE_FEE = 2000;
const FREE_HOURS = 24;
const HOUR = 3600_000;

const iso = (ms: number) => new Date(ms).toISOString();

/** In-memory LoktaApi mirroring the seed data and backend rules closely enough for screen tests. */
export class FakeLoktaApi implements LoktaApi {
  online = true;
  now = () => Date.now();
  calls: { method: Method; args: unknown[] }[] = [];

  userId: string | null = 'ac000000-0000-4000-8000-000000000001';
  profile: Profile = {
    id: 'ac000000-0000-4000-8000-000000000001',
    full_name: 'Daffa Aditya',
    phone: '08878876554',
    address: 'Jalan Gang Haji Ipin No. 11, Cinere, Depok',
    avatar_url: null,
    language: 'id',
    role: 'customer',
  };
  balance = 150000;
  pin: string | null = '123456';
  pinAttempts = 0;
  pinLockedUntil: number | null = null;
  tickets = new Map<string, { expires: number; used: boolean }>();
  promos: Record<string, number> = { LOKTA20: 20 };

  stations: StationOption[] = [
    { stationId: 'st-fatmawati', name: 'MRT Fatmawati', type: 'mrt', lat: -6.29245, lng: 106.79295, isOnline: true, availableOfSize: 5, totalOfSize: 8, availableTotal: 12, predictedOccupancy: 0.25, anomalies30d: 0 },
    { stationId: 'st-cipete', name: 'MRT Cipete Raya', type: 'mrt', lat: -6.27836, lng: 106.7977, isOnline: true, availableOfSize: 3, totalOfSize: 8, availableTotal: 9, predictedOccupancy: 0.2, anomalies30d: 1 },
    { stationId: 'st-serpong', name: 'Stasiun KRL Serpong', type: 'krl', lat: -6.32003, lng: 106.66553, isOnline: false, availableOfSize: 6, totalOfSize: 8, availableTotal: 14, predictedOccupancy: 0.2, anomalies30d: 0 },
  ];

  orders: OrderDetail[] = [];
  events = new Map<string, OrderEvent[]>();
  accessVersions = new Map<string, number>();
  paidUntil = new Map<string, number>();
  notifications: AppNotification[] = [];
  /** order id → courier id (null = unclaimed) */
  couriers = new Map<string, string | null>();
  courierId = 'ac000000-0000-4000-8000-000000000002';
  /** Station tickets handed out (`<stationId>:<ticket>`); clear to simulate expiry. */
  stationTickets = new Set<string>();
  /** The kiosk code the app holds has rotated away: only a valid courier ticket still opens. */
  codeExpired = false;

  private failures = new Map<Method, string[]>();
  private authListeners = new Set<(id: string | null) => void>();
  private userHandlers = new Set<UserHandlers>();
  private seq = 0;

  constructor() {
    const now = this.now();
    const make = (code: string, status: OrderStatus, station: StationOption, size: CompartmentSize, compartment: number | null, extra: Partial<OrderDetail> = {}): OrderDetail => ({
      id: `o-${code}`,
      code,
      status,
      size,
      shop_name: 'Shopee Products',
      package_ref: `RESI${code.slice(3)}`,
      total: PRICES[size] + SERVICE_FEE,
      reserved_until: null,
      ready_at: null,
      created_at: iso(now - 2 * 24 * HOUR),
      station: { id: station.stationId, name: station.name },
      compartment: compartment === null ? null : { number: compartment },
      items: [{ name: 'Cat Food', price: 100000, qty: 2 }],
      base_price: PRICES[size],
      service_fee: SERVICE_FEE,
      discount: 0,
      access_version: 1,
      paid_at: iso(now - 2 * 24 * HOUR),
      picked_up_at: null,
      ...extra,
    });
    const [fat, cip, ser] = this.stations as [StationOption, StationOption, StationOption];
    this.orders = [
      make('LKT000101', 'awaiting_dropoff', fat, 'M', 9),
      make('LKT000102', 'in_transit', ser, 'S', 1),
      make('LKT000103', 'ready_for_pickup', fat, 'S', 1, { ready_at: iso(now - 3 * HOUR), shop_name: 'Package From Nilla' }),
      make('LKT000104', 'ready_for_pickup', cip, 'M', 9, { ready_at: iso(now - 3 * HOUR), shop_name: 'Package From Kofipah' }),
      make('LKT000105', 'completed', fat, 'L', 14, { ready_at: iso(now - 30 * HOUR), picked_up_at: iso(now - 25 * HOUR) }),
      make('LKT000106', 'expired', fat, 'S', 2, { paid_at: null }),
    ];
    for (const o of this.orders) {
      this.events.set(o.id, [
        { id: ++this.seq, status: 'awaiting_dropoff', description: 'Picked up from seller', location: "Seller's Location, BSD City", created_at: iso(now - 47 * HOUR) },
        { id: ++this.seq, status: 'in_transit', description: 'In transit', location: 'Transit Hub Tangerang', created_at: iso(now - 30 * HOUR) },
      ]);
      this.accessVersions.set(o.id, 1);
    }
    this.notifications = [
      { id: 'n1', type: 'promo', title: 'Exclusive Offer!', body: 'Get 20% off with code LOKTA20', data: {}, read_at: null, created_at: iso(now - 10 * 60_000) },
      { id: 'n2', type: 'ready_for_pickup', title: 'Your package is ready for pickup!', body: 'Locker #1 at MRT Fatmawati', data: { order_id: 'o-LKT000103' }, read_at: null, created_at: iso(now - 3 * HOUR) },
    ];
  }

  // ---------- test helpers ----------
  failNext(method: Method, code = 'network') {
    const list = this.failures.get(method) ?? [];
    list.push(code);
    this.failures.set(method, list);
  }

  emitOrderChange(orderId: string) {
    this.userHandlers.forEach((h) => h.onOrderChange(orderId));
  }

  emitNotification(n: AppNotification) {
    this.notifications.unshift(n);
    this.userHandlers.forEach((h) => h.onNotification(n));
  }

  emitAuth(userId: string | null) {
    this.userId = userId;
    this.authListeners.forEach((cb) => cb(userId));
  }

  order(code: string): OrderDetail {
    const o = this.orders.find((x) => x.code === code || x.id === code);
    if (!o) throw new Error(`no order ${code}`);
    return o;
  }

  private async call(method: Method, args: unknown[]) {
    this.calls.push({ method, args });
    await Promise.resolve();
    if (!this.online) throw new LoktaApiError('network');
    const code = this.failures.get(method)?.shift();
    if (code) throw new LoktaApiError(code);
  }

  private ownOrder(id: string): OrderDetail {
    const o = this.orders.find((x) => x.id === id);
    if (!o) throw new LoktaApiError('forbidden');
    return o;
  }

  private consumeTicket(ticket?: string) {
    const t = ticket ? this.tickets.get(ticket) : undefined;
    if (!t || t.used || t.expires < this.now()) throw new LoktaApiError('invalid_pin_ticket');
    t.used = true;
  }

  private windowEnd(o: OrderDetail): number | null {
    if (!o.ready_at) return null;
    return Math.max(Date.parse(o.ready_at) + FREE_HOURS * HOUR, this.paidUntil.get(o.id) ?? 0);
  }

  private overdue(o: OrderDetail) {
    const end = this.windowEnd(o);
    if (end === null || this.now() <= end) return { overdue: false, blocks: 0, amount: 0, end };
    const blocks = Math.ceil((this.now() + 30 * 60_000 - end) / (12 * HOUR));
    return { overdue: true, blocks, amount: blocks * 2000, end };
  }

  // ---------- auth ----------
  async signIn(email: string, password: string) {
    await this.call('signIn', [email, password]);
    this.emitAuth(this.profile.id);
  }

  async signUp(input: { fullName: string; email: string; phone: string; password: string }) {
    await this.call('signUp', [input]);
    this.profile = { ...this.profile, full_name: input.fullName, phone: input.phone };
    this.emitAuth(this.profile.id);
  }

  async signOut() {
    await this.call('signOut', []);
    this.emitAuth(null);
  }

  async currentUserId() {
    return this.userId;
  }

  onAuthChange(callback: (userId: string | null) => void) {
    this.authListeners.add(callback);
    return () => {
      this.authListeners.delete(callback);
    };
  }

  // ---------- profile & wallet ----------
  async getProfile() {
    await this.call('getProfile', []);
    return { ...this.profile };
  }

  async updateProfile(patch: Partial<Pick<Profile, 'full_name' | 'phone' | 'address' | 'language'>>) {
    await this.call('updateProfile', [patch]);
    this.profile = { ...this.profile, ...patch };
  }

  async getBalance() {
    await this.call('getBalance', []);
    return this.balance;
  }

  async topUp(amount: number) {
    await this.call('topUp', [amount]);
    this.balance += amount;
    return this.balance;
  }

  async verifyPin(pin: string): Promise<VerifyPinResult> {
    await this.call('verifyPin', [pin]);
    if (this.pinLockedUntil && this.pinLockedUntil > this.now()) {
      return { ok: false, error: 'pin_locked', locked_until: iso(this.pinLockedUntil) };
    }
    if (!this.pin) return { ok: false, error: 'pin_not_set' };
    if (pin !== this.pin) {
      this.pinAttempts += 1;
      if (this.pinAttempts >= 5) {
        this.pinAttempts = 0;
        this.pinLockedUntil = this.now() + 15 * 60_000;
        return { ok: false, error: 'pin_locked', locked_until: iso(this.pinLockedUntil) };
      }
      return { ok: false, error: 'invalid_pin', attempts_left: 5 - this.pinAttempts };
    }
    this.pinAttempts = 0;
    const ticket = `ticket-${++this.seq}`;
    const expires = this.now() + 2 * 60_000;
    this.tickets.set(ticket, { expires, used: false });
    return { ok: true, ticket, expires_at: iso(expires) };
  }

  async setPin(pin: string, ticket?: string) {
    await this.call('setPin', [pin, ticket]);
    if (!/^\d{6}$/.test(pin)) throw new LoktaApiError('invalid_pin_format');
    if (this.pin) this.consumeTicket(ticket);
    this.pin = pin;
  }

  // ---------- stations & orders ----------
  async stationOptions(size: CompartmentSize) {
    await this.call('stationOptions', [size]);
    return this.stations.map((s) => ({ ...s }));
  }

  async quote(size: CompartmentSize, promo?: string): Promise<Quote> {
    await this.call('quote', [size, promo]);
    const base = PRICES[size];
    const pct = promo ? this.promos[promo.trim().toUpperCase()] : undefined;
    const discount = pct ? Math.floor((base * pct) / 100) : 0;
    return { base_price: base, service_fee: SERVICE_FEE, discount, total: base + SERVICE_FEE - discount, promo_valid: pct !== undefined };
  }

  async createOrder(input: CreateOrderInput): Promise<OrderSummary> {
    await this.call('createOrder', [input]);
    const station = this.stations.find((s) => s.stationId === input.stationId);
    if (!station) throw new LoktaApiError('station_not_found');
    if (!station.isOnline) throw new LoktaApiError('station_offline');
    const q = await this.quote(input.size, input.promo);
    this.calls.pop();
    const id = `o-new-${++this.seq}`;
    const order: OrderDetail = {
      id,
      code: `LKT9${String(this.seq).padStart(5, '0')}`,
      status: 'pending_payment',
      size: input.size,
      shop_name: null,
      package_ref: input.packageRef,
      total: q.total,
      reserved_until: iso(this.now() + 15 * 60_000),
      ready_at: null,
      created_at: iso(this.now()),
      station: { id: station.stationId, name: station.name },
      compartment: { number: 13 },
      items: [],
      base_price: q.base_price,
      service_fee: q.service_fee,
      discount: q.discount,
      access_version: 1,
      paid_at: null,
      picked_up_at: null,
    };
    this.orders.unshift(order);
    this.events.set(id, [{ id: ++this.seq, status: 'pending_payment', description: 'Order created', location: station.name, created_at: iso(this.now()) }]);
    this.accessVersions.set(id, 1);
    return order;
  }

  async payOrder(orderId: string, method: PaymentMethod, ticket?: string) {
    await this.call('payOrder', [orderId, method, ticket]);
    const o = this.ownOrder(orderId);
    if (o.status !== 'pending_payment') throw new LoktaApiError('invalid_status');
    if (o.reserved_until && Date.parse(o.reserved_until) <= this.now()) throw new LoktaApiError('reservation_expired');
    if (method === 'lokta_credit') {
      this.consumeTicket(ticket);
      if (this.balance < o.total) throw new LoktaApiError('insufficient_balance');
      this.balance -= o.total;
    }
    o.status = 'awaiting_dropoff';
    o.paid_at = iso(this.now());
  }

  async cancelOrder(orderId: string) {
    await this.call('cancelOrder', [orderId]);
    const o = this.ownOrder(orderId);
    if (o.status !== 'pending_payment') throw new LoktaApiError('invalid_status');
    o.status = 'cancelled';
  }

  async listOrders(): Promise<OrderSummary[]> {
    await this.call('listOrders', []);
    return this.orders.map((o) => ({ ...o }));
  }

  async getOrder(id: string): Promise<OrderDetail> {
    await this.call('getOrder', [id]);
    return { ...this.ownOrder(id), access_version: this.accessVersions.get(id) ?? 1 };
  }

  async orderEvents(id: string): Promise<OrderEvent[]> {
    await this.call('orderEvents', [id]);
    return [...(this.events.get(id) ?? [])];
  }

  // ---------- access ----------
  async accessState(orderId: string): Promise<AccessState> {
    await this.call('accessState', [orderId]);
    const o = this.ownOrder(orderId);
    const d = this.overdue(o);
    return {
      status: o.status,
      window_end: d.end === null ? null : iso(d.end),
      overdue: d.overdue,
      blocks_due: d.blocks,
      amount_due: d.amount,
      access_version: this.accessVersions.get(orderId) ?? 1,
    };
  }

  async issueAccessToken(orderId: string): Promise<AccessToken> {
    await this.call('issueAccessToken', [orderId]);
    const o = this.ownOrder(orderId);
    if (o.status !== 'ready_for_pickup' && o.status !== 'overdue') throw new LoktaApiError('not_ready');
    const d = this.overdue(o);
    if (d.overdue) throw new LoktaApiError('overdue_fee_unpaid');
    const token = `lk_fake${String(++this.seq).padStart(26, '0')}`;
    return { token, qr: `LOKTA:A:${token}`, expires_at: iso(d.end ?? this.now()), access_version: this.accessVersions.get(orderId) ?? 1 };
  }

  async payOverdue(orderId: string, method: PaymentMethod, ticket?: string) {
    await this.call('payOverdue', [orderId, method, ticket]);
    const o = this.ownOrder(orderId);
    const d = this.overdue(o);
    if (!d.overdue) throw new LoktaApiError('nothing_due');
    if (method === 'lokta_credit') {
      this.consumeTicket(ticket);
      if (this.balance < d.amount) throw new LoktaApiError('insufficient_balance');
      this.balance -= d.amount;
    }
    const until = (d.end ?? this.now()) + d.blocks * 12 * HOUR;
    this.paidUntil.set(orderId, until);
    o.status = 'ready_for_pickup';
    const version = (this.accessVersions.get(orderId) ?? 1) + 1;
    this.accessVersions.set(orderId, version);
    return { amount: d.amount, window_end: iso(until), access_version: version };
  }

  async requestUnlock(stationId: string, code: string, orderId?: string, ticket?: string): Promise<UnlockResult> {
    await this.call('requestUnlock', ticket === undefined ? [stationId, code, orderId] : [stationId, code, orderId, ticket]);
    const ticketOk = this.profile.role === 'courier' && ticket !== undefined && this.stationTickets.has(`${stationId}:${ticket}`);
    if (this.codeExpired && !ticketOk) throw new LoktaApiError('qr_expired');
    if (this.profile.role === 'courier') {
      // drop-off: the courier's own (or unclaimed) parcels for this station
      const mine = this.orders.filter(
        (o) => o.station.id === stationId && (o.status === 'awaiting_dropoff' || o.status === 'in_transit') && (!orderId || o.id === orderId) &&
          [null, this.courierId].includes(this.couriers.get(o.id) ?? null),
      );
      if (mine.length === 0) throw new LoktaApiError('no_eligible_order');
      if (mine.length > 1) {
        return { status: 'choose_order', orders: mine.map((o) => ({ id: o.id, code: o.code, compartment_number: o.compartment?.number ?? 0, size: o.size })) };
      }
      this.couriers.set(mine[0]!.id, this.courierId);
      const result: UnlockResult = { status: 'unlocking', command_id: `cmd-${++this.seq}`, order_id: mine[0]!.id, compartment_number: mine[0]!.compartment?.number ?? 0 };
      if (this.codeExpired) return result; // opened with the ticket: not renewed
      const issued = `st_fake${++this.seq}`;
      this.stationTickets.add(`${stationId}:${issued}`);
      return { ...result, ticket: issued, ticket_expires_at: iso(this.now() + 10 * 60_000) };
    }
    const candidates = this.orders.filter(
      (o) => o.station.id === stationId && (o.status === 'ready_for_pickup' || o.status === 'overdue') && (!orderId || o.id === orderId),
    );
    if (candidates.length === 0) throw new LoktaApiError('no_eligible_order');
    if (candidates.length > 1) {
      return {
        status: 'choose_order',
        orders: candidates.map((o) => ({ id: o.id, code: o.code, compartment_number: o.compartment?.number ?? 0, size: o.size })),
      };
    }
    const o = candidates[0]!;
    if (this.overdue(o).overdue) throw new LoktaApiError('overdue_fee_unpaid');
    return { status: 'unlocking', command_id: `cmd-${++this.seq}`, order_id: o.id, compartment_number: o.compartment?.number ?? 0 };
  }

  // ---------- notifications ----------
  async listNotifications() {
    await this.call('listNotifications', []);
    return this.notifications.map((n) => ({ ...n }));
  }

  async markNotificationRead(id: string) {
    await this.call('markNotificationRead', [id]);
    const n = this.notifications.find((x) => x.id === id);
    if (n) n.read_at = iso(this.now());
  }

  // ---------- courier ----------
  private stationOf(id: string) {
    const s = this.stations.find((x) => x.stationId === id)!;
    return { id: s.stationId, name: s.name, lat: s.lat, lng: s.lng };
  }

  async courierTasks(): Promise<CourierTask[]> {
    await this.call('courierTasks', []);
    return this.orders
      .filter((o) => (o.status === 'awaiting_dropoff' || o.status === 'in_transit'))
      .filter((o) => {
        const c = this.couriers.get(o.id) ?? null;
        return c === null || c === this.courierId;
      })
      .map((o) => ({ ...o, station: this.stationOf(o.station.id), courier_id: this.couriers.get(o.id) ?? null }));
  }

  async courierHistory(): Promise<OrderSummary[]> {
    await this.call('courierHistory', []);
    return this.orders.filter(
      (o) => this.couriers.get(o.id) === this.courierId && ['ready_for_pickup', 'overdue', 'picked_up', 'completed'].includes(o.status),
    );
  }

  async courierPickup(orderId: string) {
    await this.call('courierPickup', [orderId]);
    const o = this.ownOrder(orderId);
    const c = this.couriers.get(orderId) ?? null;
    if (c !== null && c !== this.courierId) throw new LoktaApiError('order_taken');
    if (o.status === 'in_transit' && c === null) {
      // already on its way (shop journey): taken over from the hub, status unchanged
      this.couriers.set(orderId, this.courierId);
      return;
    }
    if (o.status !== 'awaiting_dropoff') throw new LoktaApiError('invalid_status');
    this.couriers.set(orderId, this.courierId);
    o.status = 'in_transit';
  }

  async reportProblem(orderId: string, kind: ProblemKind, _note?: string): Promise<ProblemResult> {
    await this.call('reportProblem', [orderId, kind]);
    if (kind !== 'compartment_broken' && kind !== 'parcel_too_big') throw new LoktaApiError('invalid_kind');
    const o = this.ownOrder(orderId);
    if (o.status !== 'awaiting_dropoff' && o.status !== 'in_transit') throw new LoktaApiError('invalid_status');
    const next = kind === 'compartment_broken' ? o.size : o.size === 'S' ? 'M' : o.size === 'M' ? 'L' : null;
    if (!next) return { status: 'no_replacement' };
    const previous = o.compartment?.number ?? 0;
    o.size = next;
    o.compartment = { number: 13 };
    this.couriers.set(orderId, this.couriers.get(orderId) ?? this.courierId);
    return { status: 'moved', compartment_number: 13, size: next, previous_number: previous };
  }

  lastCourierLocation: { lat: number; lng: number; accuracy?: number } | null = null;
  /** order id → journey waypoints with coordinates */
  waypoints = new Map<string, OrderTracking['waypoints']>();
  /** order id → courier position (shown only while in transit) */
  courierPositions = new Map<string, NonNullable<OrderTracking['courier']>>();
  /** order id → compartment temperature */
  lockerTemperatures = new Map<string, number>();

  async orderTracking(orderId: string): Promise<OrderTracking> {
    await this.call('orderTracking', [orderId]);
    const o = this.ownOrder(orderId);
    const stored = o.status === 'ready_for_pickup' || o.status === 'overdue';
    return {
      status: o.status,
      station: this.stationOf(o.station.id),
      waypoints: [...(this.waypoints.get(orderId) ?? [])],
      courier: o.status === 'in_transit' ? (this.courierPositions.get(orderId) ?? null) : null,
      compartment: stored && o.compartment ? { number: o.compartment.number, temperature_c: this.lockerTemperatures.get(orderId) ?? null } : null,
    };
  }

  async courierUpdateLocation(lat: number, lng: number, accuracy?: number) {
    await this.call('courierUpdateLocation', [lat, lng, accuracy]);
    this.lastCourierLocation = accuracy === undefined ? { lat, lng } : { lat, lng, accuracy };
  }

  // ---------- admin ----------
  /** compartment id → maintenance (admin-set) */
  maintenance = new Set<string>();
  anomalyRows: AdminAnomaly[] = [
    { id: 'an-1', station_id: 'st-fatmawati', station_name: 'MRT Fatmawati', compartment_number: null, type: 'offline',
      severity: 'high', note: null, created_at: iso(Date.now() - 10 * 60_000), resolved_at: null, resolved_by_name: null },
  ];

  /** 16 compartments per station like the seed (#1–8 S, #9–13 M, #14–16 L), status taken from the fake orders. */
  private adminCompartments(stationId: string): AdminCompartment[] {
    return Array.from({ length: 16 }, (_, i) => {
      const number = i + 1;
      const id = `cmp-${stationId}-${number}`;
      const o = this.orders.find(
        (x) => x.station.id === stationId && x.compartment?.number === number &&
               ['awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue'].includes(x.status),
      );
      const status: AdminCompartment['status'] = this.maintenance.has(id)
        ? 'maintenance'
        : !o ? 'available' : o.status === 'ready_for_pickup' || o.status === 'overdue' ? 'occupied' : 'reserved';
      return {
        id, number, size: number <= 8 ? 'S' : number <= 13 ? 'M' : 'L', status, door_state: 'locked',
        has_parcel: status === 'occupied', temperature_c: 29,
        order_id: o?.id ?? null, order_code: o?.code ?? null, order_status: o?.status ?? null,
        ready_at: o?.ready_at ?? null, customer_name: o ? this.profile.full_name : null,
      };
    });
  }

  async adminSummary(): Promise<AdminSummary> {
    await this.call('adminSummary', []);
    const all = this.stations.flatMap((st) => this.adminCompartments(st.stationId));
    const occupied = all.filter((c) => c.status === 'occupied').length;
    const inService = all.filter((c) => c.status !== 'maintenance').length;
    const open = this.anomalyRows.filter((a) => !a.resolved_at);
    return {
      stations_total: this.stations.length, stations_online: this.stations.filter((st) => st.isOnline).length,
      compartments_total: all.length, compartments_occupied: occupied,
      occupancy: inService ? Math.round((occupied / inService) * 100) / 100 : 0,
      active_orders: this.orders.filter((o) => ['awaiting_dropoff', 'in_transit', 'ready_for_pickup', 'overdue'].includes(o.status)).length,
      open_anomalies: open.length, open_critical: open.filter((a) => a.severity === 'high').length,
    };
  }

  async adminStations(): Promise<AdminStation[]> {
    await this.call('adminStations', []);
    return this.stations.map((st) => {
      const cs = this.adminCompartments(st.stationId);
      return {
        id: st.stationId, name: st.name, type: st.type, address: null, lat: st.lat, lng: st.lng, is_online: st.isOnline,
        battery_pct: 90, solar_watt: 150, last_heartbeat_at: iso(Date.now()), avg_temp_c: 29,
        compartments_total: cs.length, occupied: cs.filter((c) => c.status === 'occupied').length,
        available: cs.filter((c) => c.status === 'available').length, maintenance: cs.filter((c) => c.status === 'maintenance').length,
        open_anomalies: this.anomalyRows.filter((a) => a.station_id === st.stationId && !a.resolved_at).length,
      };
    });
  }

  async adminStationCompartments(stationId: string) {
    await this.call('adminStationCompartments', [stationId]);
    return this.adminCompartments(stationId);
  }

  async adminAnomalies(openOnly: boolean) {
    await this.call('adminAnomalies', [openOnly]);
    return this.anomalyRows.filter((a) => !openOnly || !a.resolved_at).map((a) => ({ ...a }));
  }

  private adminCompartment(id: string) {
    const stationId = id.replace(/^cmp-/, '').replace(/-\d+$/, '');
    const c = this.adminCompartments(stationId).find((x) => x.id === id);
    if (!c) throw new LoktaApiError('not_found');
    return c;
  }

  async adminUnlock(compartmentId: string, reason: string) {
    await this.call('adminUnlock', [compartmentId, reason]);
    if (!reason.trim()) throw new LoktaApiError('reason_required');
    this.adminCompartment(compartmentId);
  }

  async adminSetMaintenance(compartmentId: string, on: boolean, reason: string) {
    await this.call('adminSetMaintenance', [compartmentId, on, reason]);
    if (!reason.trim()) throw new LoktaApiError('reason_required');
    const c = this.adminCompartment(compartmentId);
    if (on && c.status !== 'available') throw new LoktaApiError('compartment_in_use');
    if (!on && c.status !== 'maintenance') throw new LoktaApiError('invalid_status');
    if (on) this.maintenance.add(compartmentId);
    else this.maintenance.delete(compartmentId);
  }

  async adminResolveAnomaly(anomalyId: string, note?: string) {
    await this.call('adminResolveAnomaly', note === undefined ? [anomalyId] : [anomalyId, note]);
    const a = this.anomalyRows.find((x) => x.id === anomalyId);
    if (!a) throw new LoktaApiError('not_found');
    if (a.resolved_at) throw new LoktaApiError('already_resolved');
    a.resolved_at = iso(Date.now());
  }

  private adminListeners = new Set<(table: AdminTable) => void>();

  /** Simulates an admin realtime change. */
  emitAdmin(table: AdminTable) {
    this.adminListeners.forEach((l) => l(table));
  }

  subscribeAdmin(onChange: (table: AdminTable) => void) {
    this.calls.push({ method: 'subscribeAdmin', args: [] });
    this.adminListeners.add(onChange);
    return () => {
      this.adminListeners.delete(onChange);
    };
  }

  subscribeUser(userId: string, handlers: UserHandlers) {
    this.calls.push({ method: 'subscribeUser', args: [userId] });
    this.userHandlers.add(handlers);
    return () => {
      this.userHandlers.delete(handlers);
    };
  }
}
