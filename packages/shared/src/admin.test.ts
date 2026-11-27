import { describe, expect, it } from 'vitest';
import { ANOMALY_TYPE_LABEL, compartmentTone, storedFor } from './admin';
import { Constants } from './database.types';

describe('compartmentTone', () => {
  it('an open door wins over everything', () => {
    expect(compartmentTone({ status: 'occupied', door_state: 'open', order_status: 'ready_for_pickup' })).toBe('open');
  });
  it('an overdue parcel is flagged', () => {
    expect(compartmentTone({ status: 'occupied', door_state: 'locked', order_status: 'overdue' })).toBe('overdue');
  });
  it('maintenance', () => {
    expect(compartmentTone({ status: 'maintenance', door_state: 'locked', order_status: null })).toBe('maintenance');
  });
  it('otherwise the compartment status', () => {
    expect(compartmentTone({ status: 'reserved', door_state: 'locked', order_status: 'in_transit' })).toBe('reserved');
  });
});

describe('storedFor', () => {
  it('hours and minutes since ready', () => {
    expect(storedFor('2026-11-27T01:00:00Z', new Date('2026-11-27T03:25:00Z'))).toEqual({ hours: 2, minutes: 25 });
  });
  it('null when not stored', () => {
    expect(storedFor(null, new Date())).toBeNull();
  });
});

it('labels every anomaly type', () => {
  expect(Object.keys(ANOMALY_TYPE_LABEL).sort()).toEqual([...Constants.public.Enums.anomaly_type].sort());
});

it('only a parcel waiting for its customer makes an unlock risky', async () => {
  const { unlockRisksOrder } = await import('./admin');
  expect(unlockRisksOrder({ has_parcel: true, order_status: 'ready_for_pickup' })).toBe(true);
  expect(unlockRisksOrder({ has_parcel: true, order_status: 'overdue' })).toBe(true);
  expect(unlockRisksOrder({ has_parcel: false, order_status: 'in_transit' })).toBe(false);
  expect(unlockRisksOrder({ has_parcel: false, order_status: null })).toBe(false);
});
