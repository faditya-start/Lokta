// fireEvent instead of userEvent: userEvent awaits real timers, which are faked here
import { act, fireEvent, render, screen } from '@testing-library/react';
import { FakeDeviceApi } from '../device/fakeApi';
import { seedRows, station } from '../simulator/testSeed';
import { SimulatorScreen } from './SimulatorScreen';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const reports = (fake: FakeDeviceApi) => fake.calls.filter((c) => c.method === 'report').map((c) => c.args);

function setup(rows = seedRows()) {
  const fake = new FakeDeviceApi();
  render(<SimulatorScreen api={fake} station={station} compartments={rows} onLogout={() => {}} />);
  act(() => fake.emitStatus('SUBSCRIBED'));
  return fake;
}

it('full drop-off by hand: open, insert parcel, close', async () => {
  const fake = setup();
  await act(() => vi.advanceTimersByTimeAsync(0));
  act(() => fake.emitCommand({ id: 'k1', compartment_id: 'c13', purpose: 'dropoff', status: 'pending', created_at: '' }));
  await act(() => vi.advanceTimersByTimeAsync(600));
  expect(screen.getByText('Loker #13 terbuka')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Masukkan paket loker #13' }));
  await act(() => vi.advanceTimersByTimeAsync(0));
  fireEvent.click(screen.getByRole('button', { name: 'Tutup pintu loker #13' }));
  await act(() => vi.advanceTimersByTimeAsync(0));

  expect(reports(fake)).toEqual([['c13', 'door_open'], ['c13', 'parcel_in'], ['c13', 'door_close']]);
  expect(screen.getByText('Tunjukkan QR dari app LOKTA ke pemindai')).toBeInTheDocument();
});

it('auto mode completes a pickup without clicks', async () => {
  const fake = setup();
  await act(() => vi.advanceTimersByTimeAsync(0));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mode otomatis' }));
  act(() => fake.emitCommand({ id: 'k2', compartment_id: 'c14', purpose: 'pickup', status: 'pending', created_at: '' }));
  await act(() => vi.advanceTimersByTimeAsync(4100));
  expect(reports(fake)).toEqual([['c14', 'door_open'], ['c14', 'parcel_out'], ['c14', 'door_close']]);
});

it('renders every compartment and the courier code, without a station QR', async () => {
  setup();
  await act(() => vi.advanceTimersByTimeAsync(0));
  for (const n of [12, 13, 14]) expect(screen.getByLabelText(`Loker #${n}`)).toBeInTheDocument();
  expect(screen.getByText('Kode kurir')).toBeInTheDocument();
  expect(screen.queryByLabelText('QR stasiun')).not.toBeInTheDocument();
});

it('disables door controls while offline', async () => {
  const fake = setup();
  await act(() => vi.advanceTimersByTimeAsync(0));
  act(() => fake.emitCommand({ id: 'k3', compartment_id: 'c13', purpose: 'dropoff', status: 'pending', created_at: '' }));
  await act(() => vi.advanceTimersByTimeAsync(600));
  act(() => fake.emitStatus('CHANNEL_ERROR'));
  expect(screen.getByRole('button', { name: 'Masukkan paket loker #13' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Tutup pintu loker #13' })).toBeDisabled();
});

it('shows why a pasted customer QR was refused', async () => {
  const fake = setup();
  fake.redeemResults = [{ ok: false, code: 'access_revoked' }];
  await act(() => vi.advanceTimersByTimeAsync(0));
  fireEvent.change(screen.getByLabelText('Kode akses'), { target: { value: 'LOKTA:A:lk_old' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(fake.calls).toContainEqual({ method: 'redeemToken', args: ['lk_old'] });
  expect(screen.getByText('QR ini sudah tidak berlaku')).toBeInTheDocument();
});
