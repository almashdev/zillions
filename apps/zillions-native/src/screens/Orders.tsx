import { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, Text } from 'react-native';
import { money, statusWords, type Me, type Order } from '../api';
import { api, siteUrl, SITE } from '../session';
import { Button, Card, Empty, Enter, H1, Note, P, Screen, Skeleton, success, useTheme } from '../ui';
import { HIT } from '../theme';

export function Orders({ open }: { open: (number: string) => void }) {
  const { c } = useTheme();
  const [me, setMe] = useState<Me | null>(null); const [rows, setRows] = useState<Order[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, o] = await Promise.all([api.me(), api.orders()]);
    if (m.ok) setMe(m.data); else setErr(m.error);
    if (o.ok) { setRows(o.data.rows); setErr(null); } else setErr(o.error);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const first = me?.name?.split(' ')[0];
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Screen>
        <H1>{first ? `Hi, ${first}` : 'Your orders'}</H1>
        {err ? <Note kind="bad">{err}</Note> : null}
        {me?.terms ? (
          <Card>
            <P>We have updated our terms</P><P quiet>{me.terms.summary}</P>
            <Button kind="quiet" title="Read the terms" onPress={() => Linking.openURL(siteUrl(me.terms!.url))} />
            <Button title="I agree" onPress={async () => { const r = await api.termsAck(me.terms!); if (r.ok) { success(); load(); } else setErr(r.error); }} />
          </Card>
        ) : null}
        {me?.data_checks.map((d) => (
          <Card key={d.code}>
            <Note kind={d.level === 'blocking' ? 'bad' : 'warn'}>{d.title}</Note><P quiet>{d.text}</P>
            <Button kind="quiet" title="Open the page to fix it" onPress={() => Linking.openURL(siteUrl(d.href ?? '/account/orders'))} />
          </Card>
        ))}
        {rows === null ? <Skeleton rows={3} /> : rows.length === 0
          ? <><Empty title="No orders yet" body="Design your merch on zillions.ink. Your orders, proofs and tracking show here." /><Button title="Start designing" onPress={() => Linking.openURL(`${SITE}/catalog`)} /></>
          : rows.map((o, i) => (
            <Enter key={o.id} index={i}>
              <Pressable accessibilityRole="link" accessibilityLabel={`Order ${o.number}, ${statusWords(o.status)}`} style={{ minHeight: HIT }} onPress={() => open(o.number)}>
                <Card>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: c.text }}>Order {o.number}</Text>
                  <P quiet>{statusWords(o.status)} · {money(o.total_cents, o.currency)}</P>
                  <Text numberOfLines={2} style={{ fontSize: 13, color: c.text2 }}>{o.items.map((x) => `${x.quantity} × ${x.product_name}`).join(', ')}</Text>
                </Card>
              </Pressable>
            </Enter>
          ))}
      </Screen>
    </ScrollView>
  );
}
