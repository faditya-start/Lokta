import { rankForDisplay, reasonLabel } from '../src/features/stations/rank';
import { FakeLoktaApi } from '../src/api/fakeApi';

const user = { lat: -6.2615, lng: 106.8106 };

it('puts eligible recommendations first and keeps offline stations listed', () => {
  const stations = new FakeLoktaApi().stations;
  const ranked = rankForDisplay(user, stations);
  expect(ranked[0]!.station.name).toBe('MRT Cipete Raya');
  expect(ranked[0]!.recommended).toBe(true);
  expect(ranked[0]!.score!.reasons).toContain('nearest');
  const serpong = ranked.find((r) => r.station.name === 'Stasiun KRL Serpong')!;
  expect(serpong.recommended).toBe(false);
  expect(serpong.score!.reasons).toContain('offline');
  expect(ranked.map((r) => r.station.name)).toHaveLength(3);
});

it('labels advisor reasons in Indonesian', () => {
  expect(reasonLabel('nearest')).toBe('Terdekat');
  expect(reasonLabel('almost_full')).toBe('Hampir penuh');
});
