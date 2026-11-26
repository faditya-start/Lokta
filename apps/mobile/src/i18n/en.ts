import type { TKey } from './id';

export const en: Partial<Record<TKey, string>> = {
  'common.loading': 'Loading…',
  'common.retry': 'Try again',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.back': 'Back',
  'home.greeting': 'Hi, {name}',
  'auth.login_title': 'Sign in',
  'auth.login': 'Sign in',
  'auth.to_register': "Don't have an account? Sign up",
  'auth.register_title': 'Sign up',
  'auth.register': 'Sign up',
  'errors.insufficient_balance': 'Not enough LOKTA Credit',
  'errors.network': 'No internet connection',
  'errors.invalid_credentials': 'Wrong email or password',
  'errors.unknown': 'Something went wrong, please try again',
};
