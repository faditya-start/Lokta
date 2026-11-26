import { claimStationTab } from './tabGuard';
import { makeBus } from './testBus';

it('first tab becomes leader, second is refused', async () => {
  const bus = makeBus();
  const a = await claimStationTab('st', bus.open, 20);
  const b = await claimStationTab('st', bus.open, 20);
  expect([a.leader, b.leader]).toEqual([true, false]);
});

it('a released leader lets the next tab lead', async () => {
  const bus = makeBus();
  const a = await claimStationTab('st', bus.open, 20);
  a.release();
  const c = await claimStationTab('st', bus.open, 20);
  expect(c.leader).toBe(true);
});

it('different stations do not interfere', async () => {
  const bus = makeBus();
  const a = await claimStationTab('st1', bus.open, 20);
  const b = await claimStationTab('st2', bus.open, 20);
  expect([a.leader, b.leader]).toEqual([true, true]);
});
