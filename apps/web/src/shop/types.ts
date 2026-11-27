import type { CompartmentSize, OrderStatus, StationStats, UserRole } from '@lokta/shared';

export type ShopStation = StationStats & { name: string };
export type CartItem = { productId: string; name: string; price: number; qty: number };
export type JourneyStop = { label: string; at: string };

export class ShopApiError extends Error {
  readonly code: string;
  constructor(code: string, message: string = code) {
    super(message);
    this.code = code;
    this.name = 'ShopApiError';
  }
}

export interface ShopApi {
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  currentRole(): Promise<UserRole | null>;
  /** station_availability for this parcel size */
  stations(size: CompartmentSize): Promise<ShopStation[]>;
  checkout(input: { stationId: string; size: CompartmentSize; items: CartItem[]; packageRef: string }): Promise<{ orderId: string; code: string }>;
  /** One more stop on the simulated journey (ecommerce_advance). */
  advance(orderId: string): Promise<{ label: string; status: OrderStatus }>;
  /** Stops with coordinates so far, oldest first. */
  journey(orderId: string): Promise<JourneyStop[]>;
}
