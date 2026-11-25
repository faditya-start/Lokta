export const ORDER_STATUSES = [
  'pending_payment',
  'awaiting_dropoff',
  'in_transit',
  'ready_for_pickup',
  'picked_up',
  'completed',
  'expired',
  'cancelled',
  'overdue',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const COMPARTMENT_SIZES = ['S', 'M', 'L'] as const;
export type CompartmentSize = (typeof COMPARTMENT_SIZES)[number];

type Localized = { id: string; en: string };

export const SIZE_INFO: Record<
  CompartmentSize,
  { label: Localized; dimsCm: [number, number, number]; examples: Localized }
> = {
  S: {
    label: { id: 'Kecil', en: 'Small' },
    dimsCm: [30, 20, 10],
    examples: { id: 'Dokumen, aksesori kecil', en: 'Documents, small accessories' },
  },
  M: {
    label: { id: 'Sedang', en: 'Medium' },
    dimsCm: [40, 30, 20],
    examples: { id: 'Pakaian, sepatu', en: 'Clothes, shoes' },
  },
  L: {
    label: { id: 'Besar', en: 'Large' },
    dimsCm: [50, 40, 40],
    examples: { id: 'Paket besar, elektronik', en: 'Large parcels, electronics' },
  },
};

export const ORDER_STATUS_LABEL: Record<OrderStatus, Localized> = {
  pending_payment: { id: 'Menunggu pembayaran', en: 'Awaiting payment' },
  awaiting_dropoff: { id: 'Menunggu diantar kurir', en: 'Awaiting drop-off' },
  in_transit: { id: 'Dalam perjalanan', en: 'In transit' },
  ready_for_pickup: { id: 'Siap diambil', en: 'Ready for pickup' },
  picked_up: { id: 'Sudah diambil', en: 'Picked up' },
  completed: { id: 'Selesai', en: 'Completed' },
  expired: { id: 'Kedaluwarsa', en: 'Expired' },
  cancelled: { id: 'Dibatalkan', en: 'Cancelled' },
  overdue: { id: 'Melewati batas simpan', en: 'Storage overdue' },
};

export type OrderTab = 'all' | 'in_transit' | 'pick_up' | 'completed';

export function orderTab(status: OrderStatus): Exclude<OrderTab, 'all'> | null {
  switch (status) {
    case 'awaiting_dropoff':
    case 'in_transit':
      return 'in_transit';
    case 'ready_for_pickup':
    case 'overdue':
      return 'pick_up';
    case 'picked_up':
    case 'completed':
      return 'completed';
    default:
      return null;
  }
}

export const RESERVATION_HOLD_MIN = 15;
export const STATION_QR_ROTATE_SEC = 30;
export const HEARTBEAT_SEC = 15;
export const OFFLINE_AFTER_SEC = 45;
