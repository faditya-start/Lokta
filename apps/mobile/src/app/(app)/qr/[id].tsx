import { accessErrorCopy } from '@lokta/shared';
import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { errorMessage } from '../../../api/errors';
import type { AccessToken } from '../../../api/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ErrorText } from '../../../components/ErrorText';
import { Screen } from '../../../components/Screen';
import { qrCache } from '../../../features/access/qrCache';
import { resolveAccess } from '../../../features/access/resolveAccess';
import { canShareQr, shareQr } from '../../../features/access/shareQr';
import { getLanguage, useT } from '../../../i18n';
import { getApi } from '../../../lib/apiInstance';
import { formatDateTime, formatRupiah } from '../../../lib/format';
import { theme } from '../../../theme';

type QrRef = { toDataURL: (cb: (data: string) => void) => void };

/** How long to wait for the server before showing the saved QR (weak signal at the locker). */
export const SLOW_SERVER_MS = 3000;

export default function AccessQr() {
  const t = useT();
  const router = useRouter();
  const api = getApi();
  const { id, renewed } = useLocalSearchParams<{ id: string; renewed?: string }>();
  const order = useQuery({ queryKey: ['order', id], queryFn: () => api.getOrder(id) });
  const access = useQuery({
    queryKey: ['access', id],
    queryFn: async () => resolveAccess(api, id, await api.currentUserId()),
    networkMode: 'always', // resolveAccess itself answers with the saved QR when offline
  });

  // With weak signal at the locker the server can be slow: after a short wait, show this
  // user's saved copy (labelled) until the server answers. Server errors never fall back to it.
  const [cached, setCached] = useState<AccessToken | null>(null);
  const [waitedLong, setWaitedLong] = useState(false);
  useEffect(() => {
    let alive = true;
    api.currentUserId().then((uid) => qrCache.load(id, uid)).then((tok) => alive && setCached(tok));
    const timer = setTimeout(() => alive && setWaitedLong(true), SLOW_SERVER_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [api, id]);

  const qrRef = useRef<QrRef | null>(null);
  const view =
    access.data ??
    (access.isPending && waitedLong && cached ? { kind: 'qr' as const, token: cached, source: 'cache' as const } : undefined);
  const o = order.data;
  const lang = getLanguage();

  function share() {
    const title = t('qr.share_message', { station: o?.station.name ?? '', code: o?.code ?? '' });
    if (qrRef.current) qrRef.current.toDataURL((data) => void shareQr(data, o?.code ?? 'lokta', title));
    else void shareQr('', o?.code ?? 'lokta', title); // test renderer has no SVG ref
  }

  return (
    <Screen title={t('qr.title')}>
      {renewed === '1' && view?.kind === 'qr' && <Text style={styles.renewed}>{t('qr.renewed')}</Text>}
      {access.isError && (
        <Card tone="white">
          <ErrorText message={errorMessage(access.error)} />
          <Button title={t('common.retry')} variant="outline" busy={access.isFetching} onPress={() => void access.refetch()} />
        </Card>
      )}
      {access.isPending && !view && <Text style={styles.muted}>{t('common.loading')}</Text>}
      {view?.kind === 'renew_offline' && <Text style={styles.info}>{t('qr.renew_offline')}</Text>}

      {view?.kind === 'qr' && (
        <>
          <Text style={styles.title}>{t('qr.ready')}</Text>
          <Text style={styles.muted}>{t('qr.instructions')}</Text>
          <View style={styles.qrBox}>
            <QRCode value={view.token.qr} size={240} getRef={(c: QrRef) => (qrRef.current = c)} testID="access-qr" />
          </View>
          {view.source === 'cache' && <Text style={styles.cache}>{t('qr.from_cache')}</Text>}
          {__DEV__ && <Text selectable style={styles.dev}>{view.token.qr}</Text>}
          <Text style={styles.muted}>{t('qr.valid_until', { time: formatDateTime(view.token.expires_at, lang) })}</Text>
          {canShareQr && <Button title={t('qr.share')} variant="outline" onPress={share} />}
        </>
      )}

      {view?.kind === 'overdue' && (
        <Card tone="white" style={styles.overdue}>
          <Text style={styles.overdueTitle}>{accessErrorCopy.overdue_fee_unpaid.title}</Text>
          <Text style={styles.text}>{accessErrorCopy.overdue_fee_unpaid.hint}</Text>
          <Text style={styles.text}>{t('qr.fee_breakdown', { blocks: view.blocksDue, amount: formatRupiah(view.amountDue) })}</Text>
          <Button title={t('qr.pay_amount', { amount: formatRupiah(view.amountDue) })} variant="danger" onPress={() => router.push(`/overdue/${id}`)} />
        </Card>
      )}

      {view?.kind === 'done' && <Text style={styles.info}>{t('qr.done')}</Text>}
      {view?.kind === 'not_ready' && <Text style={styles.info}>{t('qr.not_ready')}</Text>}
      {view?.kind === 'offline_no_cache' && <Text style={styles.info}>{t('qr.offline_no_cache')}</Text>}

      {o && (
        <Card>
          <Line label={t('qr.station')} value={o.station.name} />
          {o.compartment && <Line label={t('qr.locker')} value={`#${o.compartment.number}`} />}
          <Line label="ID" value={o.code} />
        </Card>
      )}
    </Screen>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.line}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.text}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  renewed: { backgroundColor: '#DCFCE7', color: theme.colors.success, padding: 12, borderRadius: 12, textAlign: 'center', fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '800', textAlign: 'center', color: theme.colors.text },
  muted: { color: theme.colors.muted, textAlign: 'center' },
  text: { color: theme.colors.text },
  qrBox: { alignSelf: 'center', backgroundColor: theme.colors.white, padding: 16, borderRadius: theme.radius.card },
  cache: { textAlign: 'center', color: theme.colors.warning, fontSize: 12 },
  dev: { fontFamily: 'monospace', fontSize: 11, color: theme.colors.muted, textAlign: 'center' },
  overdue: { borderColor: theme.colors.danger, borderWidth: 1.5 },
  overdueTitle: { color: theme.colors.danger, fontWeight: '800', fontSize: 16 },
  info: { textAlign: 'center', color: theme.colors.navy, fontSize: 16, marginVertical: 16 },
  line: { flexDirection: 'row', justifyContent: 'space-between' },
});
