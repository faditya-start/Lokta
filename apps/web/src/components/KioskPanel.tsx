import { accessErrorCopy, encodeStationQr, STATION_QR_ROTATE_SEC } from '@lokta/shared';
import { QRCodeSVG } from 'qrcode.react';
import { copy } from '../copy';
import type { NonceInfo } from '../device/types';
import type { KioskMessage } from '../simulator/engine';

type Props = {
  stationId: string;
  stationName: string;
  nonce: NonceInfo | null;
  secondsLeft: number;
  message: KioskMessage;
  now: Date;
};

const pad = (n: number) => String(n).padStart(2, '0');
const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;

function Message({ message }: { message: KioskMessage }) {
  switch (message.kind) {
    case 'idle':
      return <p className="text-base font-medium text-slate-700">{copy.kiosk.idle}</p>;
    case 'open':
      return (
        <div>
          <p className="text-2xl font-bold text-emerald-600">{copy.kiosk.open(message.number)}</p>
          <p className="text-sm text-slate-600">{copy.kiosk.hint[message.purpose]}</p>
        </div>
      );
    case 'door_left_open':
      return <p className="text-lg font-bold text-amber-600">{copy.kiosk.doorLeftOpen(message.number)}</p>;
    case 'rejected': {
      const text = accessErrorCopy[message.code];
      return (
        <div>
          <p className="text-lg font-bold text-red-600">{text.title}</p>
          {text.hint && <p className="text-sm text-slate-600">{text.hint}</p>}
        </div>
      );
    }
    case 'offline':
      return <p className="text-lg font-bold text-red-600">{copy.kiosk.offline}</p>;
  }
}

export function KioskPanel({ stationId, stationName, nonce, secondsLeft, message, now }: Props) {
  const progress = Math.min(1, secondsLeft / STATION_QR_ROTATE_SEC);

  return (
    <section
      aria-label="Panel kiosk"
      className="flex flex-col items-center gap-4 rounded-3xl border-4 border-slate-800 bg-slate-900 p-4 text-center shadow-xl"
    >
      <div className="flex w-full items-center justify-between text-xs font-semibold text-slate-300">
        <span className="rounded bg-navy px-2 py-0.5 text-white">LOKTA</span>
        <span>{stationName}</span>
        <span>{`${pad(now.getHours())}:${pad(now.getMinutes())}`}</span>
      </div>

      <div className="w-full rounded-2xl bg-white p-4 space-y-3">
        {nonce ? (
          <>
            <QRCodeSVG
              value={encodeStationQr(stationId, nonce.nonce)}
              size={200}
              level="M"
              aria-label="QR stasiun"
              data-qr-value={encodeStationQr(stationId, nonce.nonce)}
              className="mx-auto"
            />
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
              <div className="h-full bg-navy transition-[width] duration-1000 ease-linear" style={{ width: `${progress * 100}%` }} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-500">{copy.kiosk.manualCode}</p>
              <p className="font-mono text-2xl font-bold tracking-[0.3em] text-navy">{spaced(nonce.shortCode)}</p>
            </div>
          </>
        ) : (
          <div className="flex h-64 items-center justify-center text-slate-500">{copy.kiosk.preparing}</div>
        )}
        <div aria-live="polite" className="min-h-14 flex items-center justify-center">
          <Message message={message} />
        </div>
      </div>
    </section>
  );
}
