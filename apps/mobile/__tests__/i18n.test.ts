import { setLanguage, t } from '../src/i18n';

afterEach(() => setLanguage('id'));

it('translates with variables and falls back to Indonesian', () => {
  setLanguage('id');
  expect(t('home.greeting', { name: 'Indy' })).toBe('Halo, Indy');
  setLanguage('en');
  expect(t('home.greeting', { name: 'Indy' })).toBe('Hi, Indy');
  expect(t('common.lokta_credit')).toBe('LOKTA Credit');
});

it('leaves unknown variables visible instead of crashing', () => {
  expect(t('home.greeting')).toBe('Halo, {name}');
});
