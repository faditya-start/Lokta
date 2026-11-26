import type { CompartmentSize } from '@lokta/shared';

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
