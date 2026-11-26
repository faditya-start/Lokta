import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import type { PaymentMethod } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { qrCache } from '../../../features/access/qrCache';
import { PaymentMethodPicker } from '../../../features/payment/PaymentMethodPicker';
import { PinPad } from '../../../features/payment/PinPad';
import { usePinPayment } from '../../../features/payment/usePinPayment';
import { useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

export default function OverduePayment() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const queryClient = useQueryClient();
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useQuery({ queryKey: ['accessState', id], queryFn: () => api.accessState(id) });
  const balance = useQuery({ queryKey: ['balance'], queryFn: () => api.getBalance() });
  const [method, setMethod] = useState<PaymentMethod>('lokta_credit');

  const pay = useCallback(
    async (ticket?: string) => {
      await api.payOverdue(id, method, ticket);
    },
    [api, id, method],
  );
  const payment = usePinPayment(pay);

  useEffect(() => {
    if (payment.state !== 'done') return;
    void (async () => {
      await qrCache.clear(id); // the paid version bump made the cached QR worthless
      await queryClient.invalidateQueries();
      router.replace(`/qr/${id}?renewed=1`);
    })();
  }, [payment.state, id, queryClient, router]);

  const s = state.data;
  const amount = s?.amount_due ?? 0;
  const lowBalance = method === 'lokta_credit' && balance.data !== undefined && balance.data < amount;

  if (payment.state === 'need_pin' || (payment.state === 'paying' && method === 'lokta_credit')) {
    return (
      <Screen title={t('overdue.title')}>
        <Text style={styles.amount}>{formatRupiah(amount)}</Text>
        <PinPad title={t('pay.enter_pin')} onComplete={payment.submitPin} error={payment.pinError} disabled={payment.state === 'paying'} />
        <Button title={t('common.cancel')} variant="outline" onPress={payment.reset} />
      </Screen>
    );
  }

  return (
    <Screen title={t('overdue.title')}>
      <Card tone="white">
        <Text style={styles.text}>{t('overdue.explain')}</Text>
        {s && <Text style={styles.text}>{t('qr.fee_breakdown', { blocks: s.blocks_due, amount: formatRupiah(amount) })}</Text>}
        <Text style={styles.amount}>{formatRupiah(amount)}</Text>
      </Card>
      <PaymentMethodPicker value={method} onChange={setMethod} balance={balance.data} />
      {lowBalance && <ErrorText message={t('errors.insufficient_balance')} />}
      <ErrorText message={payment.error} />
      <Button
        title={t('pay.pay_now')}
        disabled={!s || amount === 0 || lowBalance}
        busy={payment.state === 'paying'}
        onPress={() => (method === 'lokta_credit' ? payment.requestPin() : void payment.payWithoutPin())}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { color: theme.colors.text },
  amount: { fontSize: 28, fontWeight: '800', color: theme.colors.danger, textAlign: 'center' },
});
