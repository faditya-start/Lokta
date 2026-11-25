import { expect, it } from 'vitest';
import { ORDER_STATUSES, ORDER_STATUS_LABEL, orderTab } from './domain';

it('maps statuses to My Orders tabs', () => {
  expect(orderTab('awaiting_dropoff')).toBe('in_transit');
  expect(orderTab('ready_for_pickup')).toBe('pick_up');
  expect(orderTab('overdue')).toBe('pick_up');
  expect(orderTab('completed')).toBe('completed');
  expect(orderTab('pending_payment')).toBeNull();
});

it('has an id and en label for every status', () => {
  for (const s of ORDER_STATUSES) {
    expect(ORDER_STATUS_LABEL[s].id).toBeTruthy();
    expect(ORDER_STATUS_LABEL[s].en).toBeTruthy();
  }
});
