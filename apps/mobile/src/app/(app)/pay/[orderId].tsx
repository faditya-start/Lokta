import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../../api/errors';
import type { PaymentMethod } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { formatCountdown, useCountdown } from '../../../features/payment/countdown';
import { METHOD_LABEL, PaymentMethodPicker } from '../../../features/payment/PaymentMethodPicker';
import { PinPad } from '../../../features/payment/PinPad';
import { usePinPayment } from '../../../features/payment/usePinPayment';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

/** Simulated e-wallet hand-off (PRD: payments other than LOKTA Credit are simulated). */
export const WALLET_REDIRECT_MS = 1500;
const TOP_UPS = [50000, 100000, 200000];

export default function Payment() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const queryClient = useQueryClient();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const order = useQuery({ queryKey: ['order', orderId], queryFn: () => api.getOrder(orderId) });
  const balance = useQuery({ queryKey: ['balance'], queryFn: () => api.getBalance() });
  const [method, setMethod] = useState<PaymentMethod>('lokta_credit');
  const [redirecting, setRedirecting] = useState(false);
  const [showTopUp, setShowTopUp] = useState(false);
  const msLeft = useCountdown(order.data?.reserved_until);
  const expired = msLeft !== null && msLeft <= 0;

  const pay = useCallback(
    async (ticket?: string) => {
      if (method !== 'lokta_credit') {
        setRedirecting(true);
        await new Promise((r) => setTimeout(r, WALLET_REDIRECT_MS));
      }
      try {
        await api.payOrder(orderId, method, ticket);
      } finally {
        setRedirecting(false);
      }
    },
    [api, method, orderId],
  );
  const payment = usePinPayment(pay);

  useEffect(() => {
    if (payment.state !== 'done') return;
    void queryClient.invalidateQueries();
    router.replace(`/pay-status/${orderId}`);
  }, [payment.state, orderId, queryClient, router]);

  const topUp = useMutation({
    mutationFn: (amount: number) => api.topUp(amount),
    onSuccess: () => {
      setShowTopUp(false);
      void queryClient.invalidateQueries({ queryKey: ['balance'] });
    },
  });
  const cancel = useMutation({
    mutationFn: () => api.cancelOrder(orderId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      router.replace('/maps');
    },
  });

  const o = order.data;
  const lowBalance = method === 'lokta_credit' && balance.data !== undefined && o !== undefined && balance.data < o.total;

  if (payment.state === 'need_pin' || (payment.state === 'paying' && method === 'lokta_credit' && !redirecting)) {
    return (
      <Screen title={t('pay.title')}>
        {o && <Text style={styles.total}>{formatRupiah(o.total)}</Text>}
        <PinPad title={t('pay.enter_pin')} onComplete={payment.submitPin} error={payment.pinError} disabled={payment.state === 'paying'} />
        <Button title={t('common.cancel')} variant="outline" onPress={payment.reset} />
      </Screen>
    );
  }

  return (
    <Screen title={t('pay.title')}>
      {o && (
        <Card>
          <Text style={styles.text}>{t('pay.order_id', { code: o.code })}</Text>
          <Text style={styles.total}>{formatRupiah(o.total)}</Text>
          {expired ? (
            <Text style={styles.expired}>{t('pay.expired')}</Text>
          ) : (
            msLeft !== null && <Text style={styles.warning}>{t('pay.time_left', { time: formatCountdown(msLeft) })}</Text>
          )}
          <Line label={t('send.locker_fee')} value={formatRupiah(o.base_price)} />
          <Line label={t('send.service_fee')} value={formatRupiah(o.service_fee)} />
          {o.discount > 0 && <Line label={t('send.discount')} value={`-${formatRupiah(o.discount)}`} />}
        </Card>
      )}

      <PaymentMethodPicker value={method} onChange={setMethod} balance={balance.data} />

      {lowBalance && !expired && (
        <Card tone="white">
          <ErrorText message={t('errors.insufficient_balance')} />
          {showTopUp ? (
            <>
              <Text style={styles.text}>{t('pay.top_up_title')}</Text>
              <View style={styles.topUps}>
                {TOP_UPS.map((amount) => (
                  <Button key={amount} title={formatRupiah(amount)} variant="outline" busy={topUp.isPending && topUp.variables === amount} onPress={() => topUp.mutate(amount)} />
                ))}
              </View>
            </>
          ) : (
            <Button title={t('pay.top_up')} variant="outline" onPress={() => setShowTopUp(true)} />
          )}
        </Card>
      )}

      {redirecting && <Text style={styles.redirect}>{t('pay.redirect', { method: METHOD_LABEL[method] })}</Text>}
      <ErrorText message={payment.error ?? (cancel.error ? errorMessage(cancel.error) : null)} />

      <Button
        title={t('pay.pay_now')}
        disabled={!o || expired || lowBalance || o.status !== 'pending_payment'}
        busy={payment.state === 'paying'}
        onPress={() => (method === 'lokta_credit' ? payment.requestPin() : void payment.payWithoutPin())}
      />
      {expired && o ? (
        <Button title={t('pay.book_again')} variant="outline" onPress={() => router.replace(`/send/${o.station.id}?size=${o.size}&ref=${encodeURIComponent(o.package_ref ?? '')}`)} />
      ) : (
        <Button title={t('pay.cancel')} variant="outline" busy={cancel.isPending} onPress={() => cancel.mutate()} />
      )}
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.text}>{label}</Text>
      <Text style={styles.text}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  total: { fontSize: 28, fontWeight: '800', color: theme.colors.navy, textAlign: 'center' },
  text: { color: theme.colors.text },
  warning: { color: theme.colors.warning, fontWeight: '600' },
  expired: { color: theme.colors.danger, fontWeight: '700' },
  redirect: { textAlign: 'center', color: theme.colors.navy, fontWeight: '600' },
  topUps: { gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
