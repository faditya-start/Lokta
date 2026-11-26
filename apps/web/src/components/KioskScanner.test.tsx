import { act, fireEvent, render, screen } from '@testing-library/react';
import { encodeStationQr } from '@lokta/shared';
import type { StartCamera } from '../device/camera';
import { KioskScanner } from './KioskScanner';

function fakeCamera() {
  let onText: ((text: string) => void) | null = null;
  const stop = vi.fn();
  const start = vi.fn<StartCamera>(async (_video, cb) => {
    onText = cb;
    return stop;
  });
  return { start, stop, emit: (text: string) => act(() => onText!(text)) };
}

function setup(start: StartCamera, clock = { t: 0 }) {
  const onToken = vi.fn();
  const onInvalid = vi.fn();
  const utils = render(<KioskScanner onToken={onToken} onInvalid={onInvalid} startCamera={start} now={() => clock.t} />);
  return { onToken, onInvalid, clock, ...utils };
}

it('redeems an access QR from the camera once per 5 s', async () => {
  const cam = fakeCamera();
  const { onToken, clock } = setup(cam.start);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pindai QR pelanggan' })));
  cam.emit('LOKTA:A:lk_abc');
  clock.t = 400;
  cam.emit('LOKTA:A:lk_abc');
  clock.t = 900;
  cam.emit('LOKTA:A:lk_abc');
  expect(onToken).toHaveBeenCalledTimes(1);
  expect(onToken).toHaveBeenCalledWith('lk_abc');
  clock.t = 5001;
  cam.emit('LOKTA:A:lk_abc');
  expect(onToken).toHaveBeenCalledTimes(2);
});

it('accepts a pasted raw token or full QR text', () => {
  const { onToken, clock } = setup(fakeCamera().start);
  const input = screen.getByLabelText('Kode akses');
  fireEvent.change(input, { target: { value: 'lk_abc' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
  clock.t = 6000;
  fireEvent.change(input, { target: { value: 'LOKTA:A:lk_def' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
  expect(onToken.mock.calls).toEqual([['lk_abc'], ['lk_def']]);
  expect(input).toHaveValue('');
});

it('rejects station QR codes and junk', () => {
  const { onToken, onInvalid } = setup(fakeCamera().start);
  const input = screen.getByLabelText('Kode akses');
  fireEvent.change(input, { target: { value: encodeStationQr('6f1c2a40-0000-4000-8000-000000000001', 'abc') } });
  fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
  fireEvent.change(input, { target: { value: 'hello' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
  expect(onInvalid).toHaveBeenCalledTimes(2);
  expect(onToken).not.toHaveBeenCalled();
});

it('falls back to manual entry when camera permission is denied', async () => {
  const denied = vi.fn<StartCamera>(async () => {
    throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
  });
  setup(denied);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pindai QR pelanggan' })));
  expect(screen.getByText('Izin kamera ditolak — gunakan kode akses')).toBeInTheDocument();
  expect(screen.getByLabelText('Kode akses')).toBeEnabled();
});

it('stops the camera when toggled off and on unmount', async () => {
  const cam = fakeCamera();
  const { unmount } = setup(cam.start);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pindai QR pelanggan' })));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Matikan kamera' })));
  expect(cam.stop).toHaveBeenCalledTimes(1);
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Pindai QR pelanggan' })));
  unmount();
  expect(cam.stop).toHaveBeenCalledTimes(2);
});
