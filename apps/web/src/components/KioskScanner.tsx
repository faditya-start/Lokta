import { parseLoktaQr } from '@lokta/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { copy } from '../copy';
import { startZxingCamera, type StartCamera } from '../device/camera';

/** A camera sees the same QR many times per second; redeem each token at most once per window. */
export const SCAN_DEBOUNCE_MS = 5000;

type Props = {
  onToken: (token: string) => void;
  onInvalid: () => void;
  startCamera?: StartCamera;
  now?: () => number;
};

export function KioskScanner({ onToken, onInvalid, startCamera = startZxingCamera, now = Date.now }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const lastRef = useRef<{ text: string; at: number } | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [starting, setStarting] = useState(false);
  const mounted = useRef(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState('');

  // latest callbacks without restarting the camera
  const handlers = useRef({ onToken, onInvalid, now });
  handlers.current = { onToken, onInvalid, now };

  const handleText = (raw: string) => {
    const text = raw.trim();
    const { onToken: token, onInvalid: invalid, now: clock } = handlers.current;
    const at = clock();
    const last = lastRef.current;
    if (last && last.text === text && at - last.at < SCAN_DEBOUNCE_MS) return;
    lastRef.current = { text, at };

    const parsed = parseLoktaQr(text.startsWith('lk_') ? `LOKTA:A:${text}` : text);
    if (parsed.kind === 'access') token(parsed.token);
    else invalid();
  };

  const stopCamera = () => {
    stopRef.current?.();
    stopRef.current = null;
    setCameraOn(false);
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopRef.current?.();
      stopRef.current = null;
    };
  }, []);

  async function toggleCamera() {
    if (cameraOn) {
      stopCamera();
      return;
    }
    if (starting) return;
    setCameraError(null);
    setStarting(true);
    try {
      const stop = await startCamera(videoRef.current!, handleText);
      // unmounted while the camera was starting (e.g. logout during the permission prompt)
      if (!mounted.current) {
        stop();
        return;
      }
      stopRef.current = stop;
      setCameraOn(true);
    } catch (error) {
      if (!mounted.current) return;
      const denied = error instanceof Error && error.name === 'NotAllowedError';
      setCameraError(denied ? copy.scanner.cameraDenied : copy.scanner.cameraFailed);
    } finally {
      if (mounted.current) setStarting(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!manual.trim()) return;
    handleText(manual);
    setManual('');
  }

  return (
    <section aria-label={copy.scanner.title} className="rounded-2xl bg-white p-3 shadow space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-navy">{copy.scanner.title}</h2>
        <button
          type="button"
          onClick={toggleCamera}
          disabled={starting}
          className="rounded-full border border-navy px-3 py-1 text-xs font-semibold text-navy disabled:opacity-50"
        >
          {cameraOn ? copy.scanner.cameraStop : copy.scanner.camera}
        </button>
      </div>
      <video ref={videoRef} muted playsInline className={cameraOn ? 'w-full rounded-lg bg-black' : 'hidden'} />
      {cameraError && <p role="alert" className="text-xs text-amber-700">{cameraError}</p>}
      <form onSubmit={submit} className="flex gap-2">
        <label className="sr-only" htmlFor="kiosk-access-code">{copy.scanner.manualLabel}</label>
        <input
          id="kiosk-access-code"
          value={manual}
          onChange={(e) => setManual(e.target.value)}
          placeholder={copy.scanner.manualPlaceholder}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 font-mono text-xs"
        />
        <button type="submit" className="rounded-full bg-navy px-3 py-1 text-xs font-semibold text-white">
          {copy.scanner.submit}
        </button>
      </form>
    </section>
  );
}
