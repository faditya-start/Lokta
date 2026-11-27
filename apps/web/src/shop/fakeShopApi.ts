import { rankStations, type CompartmentSize, type UserRole } from '@lokta/shared';
import { SHOP_LOCATION } from './catalog';
import { ShopApiError, type CartItem, type JourneyStop, type ShopApi, type ShopStation } from './types';

type Method = keyof ShopApi;

/** In-memory ShopApi for tests: MRT Fatmawati ranks first, MRT Blok M is offline. */
export class FakeShopApi implements ShopApi {
  role: UserRole = 'customer';
  stationRows: ShopStation[] = [
    { stationId: 'st-fat', name: 'MRT Fatmawati', lat: -6.29245, lng: 106.79295, isOnline: true, availableOfSize: 6, totalOfSize: 8, predictedOccupancy: 0.5, anomalies30d: 0 },
    // closer, but nearly full and with a poor record: ranks below Fatmawati
    { stationId: 'st-cip', name: 'MRT Cipete Raya', lat: -6.27836, lng: 106.7977, isOnline: true, availableOfSize: 1, totalOfSize: 8, predictedOccupancy: 0.5, anomalies30d: 5 },
    { stationId: 'st-blm', name: 'MRT Blok M', lat: -6.24413, lng: 106.79852, isOnline: false, availableOfSize: 5, totalOfSize: 8, predictedOccupancy: 0.5, anomalies30d: 0 },
  ];
  calls: { method: Method; args: unknown[] }[] = [];
  /** Simulates a slow network for advance (a real double click lands while the first is pending). */
  advanceDelayMs = 0;

  private failures = new Map<Method, Error[]>();
  private stops = new Map<string, JourneyStop[]>();
  private stationOf = new Map<string, string>();

  get recommendedId() {
    return rankStations(SHOP_LOCATION, this.stationRows)[0]!.stationId;
  }

  failNext(method: Method, error: Error) {
    this.failures.set(method, [...(this.failures.get(method) ?? []), error]);
  }

  private async call(method: Method, args: unknown[]) {
    this.calls.push({ method, args });
    const e = this.failures.get(method)?.shift();
    if (e) throw e;
  }

  signedIn = false;

  async signIn(email: string, password: string) {
    await this.call('signIn', [email, password]);
    this.signedIn = true;
  }

  async signOut() {
    await this.call('signOut', []);
    this.signedIn = false;
  }

  async currentRole() {
    await this.call('currentRole', []);
    return this.role;
  }

  async stations(size: CompartmentSize) {
    await this.call('stations', [size]);
    // like station_availability: granted to signed-in users only
    if (!this.signedIn) throw new ShopApiError('forbidden');
    return this.stationRows.map((s) => ({ ...s }));
  }

  async checkout(input: { stationId: string; size: CompartmentSize; items: CartItem[]; packageRef: string }) {
    await this.call('checkout', [input]);
    if (this.role !== 'customer') throw new ShopApiError('forbidden');
    const orderId = 'o-990001';
    this.stationOf.set(orderId, this.stationRows.find((s) => s.stationId === input.stationId)?.name ?? '');
    this.stops.set(orderId, [{ label: 'Gudang Penjual, BSD City', at: new Date().toISOString() }]);
    return { orderId, code: 'LKT990001' };
  }

  async advance(orderId: string) {
    await this.call('advance', [orderId]);
    if (this.advanceDelayMs) await new Promise((r) => setTimeout(r, this.advanceDelayMs));
    const stops = this.stops.get(orderId) ?? [];
    const next = ['Pusat Sortir, Tangerang', 'Transit Hub, Jakarta Selatan', `Menuju ${this.stationOf.get(orderId)}`][stops.length - 1];
    if (!next) throw new ShopApiError('journey_complete');
    stops.push({ label: next, at: new Date().toISOString() });
    return { label: next, status: 'in_transit' as const };
  }

  async journey(orderId: string) {
    await this.call('journey', [orderId]);
    return [...(this.stops.get(orderId) ?? [])];
  }
}
