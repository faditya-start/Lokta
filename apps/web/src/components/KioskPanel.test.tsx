import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { KioskPanel } from './KioskPanel';

const SID = '6f1c2a40-0000-4000-8000-000000000001';

function renderKiosk(overrides: Partial<ComponentProps<typeof KioskPanel>> = {}) {
  return render(
    <KioskPanel
      stationId={SID}
      stationName="MRT Fatmawati"
      nonce={{ nonce: 'abc', shortCode: 'K7Q2MX', expiresAt: '' }}
      secondsLeft={30}
      message={{ kind: 'idle' }}
      now={new Date(2026, 10, 26, 9, 5)}
      {...overrides}
    />,
  );
}

it('renders the station QR and spaced manual code', () => {
  renderKiosk();
  const qr = screen.getByLabelText('QR stasiun');
  expect(qr.dataset.qrValue).toBe(`LOKTA:S:${SID}:abc`);
  expect(screen.getByText('K7Q 2MX')).toBeInTheDocument();
  expect(screen.getByText('Silakan scan QR dengan aplikasi LOKTA')).toBeInTheDocument();
  expect(screen.getByText('09:05')).toBeInTheDocument();
  expect(screen.getByText('MRT Fatmawati')).toBeInTheDocument();
});

it('shows the open message with the purpose hint', () => {
  renderKiosk({ message: { kind: 'open', number: 13, purpose: 'dropoff' } });
  expect(screen.getByText('Loker #13 terbuka')).toBeInTheDocument();
  expect(screen.getByText('Masukkan paket lalu tutup pintu')).toBeInTheDocument();
});

it('shows the door-left-open warning', () => {
  renderKiosk({ message: { kind: 'door_left_open', number: 4 } });
  expect(screen.getByText('Pintu loker #4 belum ditutup')).toBeInTheDocument();
});

it('shows the offline message', () => {
  renderKiosk({ message: { kind: 'offline' } });
  expect(screen.getByText('Loker offline — menyambung ulang…')).toBeInTheDocument();
});

it('shows a placeholder until the first nonce arrives', () => {
  renderKiosk({ nonce: null });
  expect(screen.getByText('Menyiapkan QR…')).toBeInTheDocument();
  expect(screen.queryByLabelText('QR stasiun')).not.toBeInTheDocument();
});

it('shows the overdue rejection with its hint', () => {
  renderKiosk({ message: { kind: 'rejected', code: 'overdue_fee_unpaid' } });
  expect(screen.getByText('Biaya penyimpanan tambahan belum dibayar')).toBeInTheDocument();
  expect(screen.getByText('Bayar di aplikasi LOKTA untuk mendapatkan QR baru')).toBeInTheDocument();
});
