import { setLanguage, t } from '../src/i18n';

afterEach(() => setLanguage('id'));

it('translates with variables and falls back to Indonesian', () => {
  setLanguage('id');
  expect(t('home.greeting', { name: 'Nilla' })).toBe('Halo, Nilla');
  setLanguage('en');
  expect(t('home.greeting', { name: 'Nilla' })).toBe('Hi, Nilla');
  expect(t('common.lokta_credit')).toBe('LOKTA Credit');
});

it('leaves unknown variables visible instead of crashing', () => {
  expect(t('home.greeting')).toBe('Halo, {name}');
});

it('has an English text for every key', () => {
  const { id } = jest.requireActual('../src/i18n/id');
  const { en } = jest.requireActual('../src/i18n/en');
  expect(Object.keys(id).filter((k) => !en[k])).toEqual([]);
});

it('shows access errors in English too', () => {
  setLanguage('en');
  const { errorMessage } = jest.requireActual('../src/api/errors');
  const { LoktaApiError } = jest.requireActual('../src/api/types');
  expect(errorMessage(new LoktaApiError('overdue_fee_unpaid'))).toBe('Extra storage fee not paid yet');
});
