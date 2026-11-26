import { useCallback, useRef, useState } from 'react';
import { errorCode, errorMessage } from '../../api/errors';
import { t } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { pinFailureText } from './pinText';

export type PinPaymentState = 'idle' | 'need_pin' | 'paying' | 'done' | 'error';

/**
 * Payment with an optional PIN step: verify_pin → single-use ticket → pay(ticket).
 * Ignores new submissions while one is in flight (double taps), and asks for the PIN
 * again when the ticket expired before the payment reached the server.
 */
export function usePinPayment(pay: (ticket?: string) => Promise<void>) {
  const [state, setState] = useState<PinPaymentState>('idle');
  const [pinError, setPinError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const run = useCallback(
    async (ticket?: string) => {
      setState('paying');
      try {
        await pay(ticket);
        setState('done');
      } catch (e) {
        if (errorCode(e) === 'invalid_pin_ticket') {
          setPinError(t('errors.invalid_pin_ticket'));
          setState('need_pin');
        } else {
          setError(errorMessage(e));
          setState('error');
        }
      }
    },
    [pay],
  );

  const requestPin = useCallback(() => {
    setPinError(null);
    setError(null);
    setState('need_pin');
  }, []);

  const submitPin = useCallback(
    async (pin: string) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setPinError(null);
      try {
        setState('paying');
        const result = await getApi().verifyPin(pin);
        if (!result.ok) {
          setPinError(pinFailureText(result));
          setState('need_pin');
          return;
        }
        await run(result.ticket);
      } catch (e) {
        setPinError(errorMessage(e));
        setState('need_pin');
      } finally {
        inFlight.current = false;
      }
    },
    [run],
  );

  const payWithoutPin = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setError(null);
    try {
      await run();
    } finally {
      inFlight.current = false;
    }
  }, [run]);

  const reset = useCallback(() => {
    setState('idle');
    setPinError(null);
    setError(null);
  }, []);

  return { state, pinError, error, requestPin, submitPin, payWithoutPin, reset };
}
