import { act, renderHook } from '@testing-library/react-native';
import { FakeLoktaApi } from '../src/api/fakeApi';
import { LoktaApiError } from '../src/api/types';
import { formatCountdown } from '../src/features/payment/countdown';
import { usePinPayment } from '../src/features/payment/usePinPayment';
import { setApi } from '../src/lib/apiInstance';

it('formats the reservation countdown', () => {
  expect(formatCountdown(899_000)).toBe('14:59');
  expect(formatCountdown(61_000)).toBe('01:01');
  expect(formatCountdown(-5)).toBe('00:00');
});

async function setup(pay: (ticket?: string) => Promise<void>) {
  const api = new FakeLoktaApi();
  setApi(api);
  const hook = await renderHook(() => usePinPayment(pay));
  return { api, hook };
}

it('shows attempts left for a wrong PIN', async () => {
  const pay = jest.fn(async () => {});
  const { hook } = await setup(pay);
  await act(async () => hook.result.current.submitPin('000000'));
  expect(hook.result.current.state).toBe('need_pin');
  expect(hook.result.current.pinError).toBe('PIN salah, sisa 4 percobaan');
  expect(pay).not.toHaveBeenCalled();
});

it('shows when the PIN is locked', async () => {
  const { api, hook } = await setup(jest.fn(async () => {}));
  api.pinLockedUntil = new Date(2026, 10, 26, 10, 15).getTime() + 365 * 24 * 3600_000; // far future, same clock time
  await act(async () => hook.result.current.submitPin('123456'));
  expect(hook.result.current.pinError).toMatch(/^PIN terkunci sampai 10:15$/);
});

it('pays with the ticket from the right PIN', async () => {
  const pay = jest.fn(async (_ticket?: string) => {});
  const { hook } = await setup(pay);
  await act(async () => hook.result.current.submitPin('123456'));
  expect(pay).toHaveBeenCalledWith(expect.stringMatching(/^ticket-/));
  expect(hook.result.current.state).toBe('done');
});

it('asks for the PIN again when the ticket expired before paying', async () => {
  const pay = jest.fn(async () => {
    throw new LoktaApiError('invalid_pin_ticket');
  });
  const { hook } = await setup(pay);
  await act(async () => hook.result.current.submitPin('123456'));
  expect(hook.result.current.state).toBe('need_pin');
  expect(hook.result.current.pinError).toBe('Sesi PIN berakhir, masukkan lagi');
});

it('ignores a second submission while paying', async () => {
  let release!: () => void;
  const pay = jest.fn(() => new Promise<void>((r) => (release = r)));
  const { hook } = await setup(pay);
  let first!: Promise<void>;
  await act(async () => {
    first = hook.result.current.payWithoutPin();
    void hook.result.current.payWithoutPin();
  });
  await act(async () => {
    release();
    await first;
  });
  expect(pay).toHaveBeenCalledTimes(1);
});
