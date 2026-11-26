import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { errorCode, errorMessage } from '../../api/errors';
import { Screen } from '../../components/Screen';
import { PinPad } from '../../features/payment/PinPad';
import { pinFailureText } from '../../features/payment/pinText';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { theme } from '../../theme';

type Step = { kind: 'current' } | { kind: 'new'; ticket?: string } | { kind: 'confirm'; ticket?: string; pin: string } | { kind: 'done' };

export default function SetPin() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const [step, setStep] = useState<Step>({ kind: 'current' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onComplete(pin: string) {
    setError(null);
    if (step.kind === 'current') {
      setBusy(true);
      try {
        const result = await api.verifyPin(pin);
        if (result.ok) setStep({ kind: 'new', ticket: result.ticket });
        else if (result.error === 'pin_not_set') setStep({ kind: 'new' });
        else setError(pinFailureText(result));
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    } else if (step.kind === 'new') {
      setStep({ kind: 'confirm', ticket: step.ticket, pin });
    } else if (step.kind === 'confirm') {
      if (pin !== step.pin) {
        setError(t('pin.mismatch'));
        setStep({ kind: 'new', ticket: step.ticket });
        return;
      }
      setBusy(true);
      try {
        await api.setPin(pin, step.ticket);
        setStep({ kind: 'done' });
        setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/profile')), 800);
      } catch (e) {
        if (errorCode(e) === 'invalid_pin_ticket') {
          setError(t('pin.has_pin'));
          setStep({ kind: 'current' });
        } else setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    }
  }

  const title = step.kind === 'current' ? t('pin.current') : step.kind === 'new' ? t('pin.new') : t('pin.confirm');

  return (
    <Screen title={t('pin.title')}>
      {step.kind === 'done' ? (
        <Text style={styles.done}>{t('pin.saved')}</Text>
      ) : (
        <>
          <PinPad title={title} onComplete={onComplete} error={error} disabled={busy} resetKey={step.kind} />
          {step.kind === 'current' && (
            <Pressable accessibilityRole="button" onPress={() => setStep({ kind: 'new' })}>
              <Text style={styles.link}>{t('pin.no_pin')}</Text>
            </Pressable>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  done: { textAlign: 'center', fontSize: 18, fontWeight: '700', color: theme.colors.success, marginTop: 32 },
  link: { textAlign: 'center', color: theme.colors.navy, fontWeight: '600' },
});
