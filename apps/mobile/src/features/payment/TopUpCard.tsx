import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage } from '../../api/errors';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { ErrorText } from '../../components/ErrorText';
import { useT } from '../../i18n';
import { getApi } from '../../lib/apiInstance';
import { formatRupiah } from '../../lib/format';
import { theme } from '../../theme';

const TOP_UPS = [50000, 100000, 200000];

/** "Not enough LOKTA Credit" with a simulated top-up (PRD ORD-5), shared by order and overdue payments. */
export function TopUpCard() {
  const t = useT();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const topUp = useMutation({
    mutationFn: (amount: number) => getApi().topUp(amount),
    onSuccess: () => {
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['balance'] });
    },
  });

  return (
    <Card tone="white">
      <ErrorText message={t('errors.insufficient_balance')} />
      {open ? (
        <>
          <Text style={styles.text}>{t('pay.top_up_title')}</Text>
          <View style={styles.list}>
            {TOP_UPS.map((amount) => (
              <Button key={amount} title={formatRupiah(amount)} variant="outline" busy={topUp.isPending && topUp.variables === amount} onPress={() => topUp.mutate(amount)} />
            ))}
          </View>
          <ErrorText message={topUp.error ? errorMessage(topUp.error) : null} />
        </>
      ) : (
        <Button title={t('pay.top_up')} variant="outline" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({ text: { color: theme.colors.text }, list: { gap: 8 } });
