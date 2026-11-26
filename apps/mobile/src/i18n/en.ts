import type { TKey } from './id';

export const en: Partial<Record<TKey, string>> = {
  'common.loading': 'Loading…',
  'common.retry': 'Try again',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.back': 'Back',
  'home.greeting': 'Hi, {name}',
  'errors.insufficient_balance': 'Not enough LOKTA Credit',
  'errors.network': 'No internet connection',
  'errors.invalid_credentials': 'Wrong email or password',
  'errors.unknown': 'Something went wrong, please try again',
};
