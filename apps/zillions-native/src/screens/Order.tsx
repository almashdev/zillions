import { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, Text } from 'react-native';
import { money, statusWords, type Order as O } from '../api';
import { api, SITE } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton, useTheme } from '../ui';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }) : '');
export function Order({ number }: { number: string }) {
  const { c } = useTheme();
  const [o, setO] = useState<O | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.order(number).then((r) => (r.ok ? setO(r.data) : setErr(r.error))); }, [number]);
  if (err) return <Screen><Note kind="bad">{err}</Note></Screen>;
  if (!o) return <Screen><Skeleton rows={4} /></Screen>;
  const page = `${SITE}/account/orders/${encodeURIComponent(o.number)}`;
  return (
    <ScrollView>
      <Screen>
        <H1>Order {o.number}</H1>
        <Note kind={o.status === 'cancelled' || o.status === 'refunded' ? 'warn' : 'ok'}>{statusWords(o.status)}</Note>
        {o.expected_from && o.expected_to && o.status !== 'delivered' ? <P quiet>Expected {day(o.expected_from)} to {day(o.expected_to)}</P> : null}
        {o.tracking ? <P>Tracking: {o.tracking}</P> : null}
        <Card>
          {o.items.map((x) => (
            <Text key={x.id} style={{ fontSize: 16, color: c.text }}>{x.quantity} × {x.product_name}{x.color ? `, ${x.color}` : ''} · {money(x.line_total_cents, o.currency)}</Text>
          ))}
          <Text style={{ fontSize: 16, fontWeight: '700', color: c.text }}>Total {money(o.total_cents, o.currency)}</Text>
          {o.paid_cents < o.total_cents && o.status !== 'cancelled' ? <Note kind="warn">{money(o.total_cents - o.paid_cents, o.currency)} still to pay</Note> : null}
        </Card>
        <Button title="Proofs, invoice and problems" onPress={() => Linking.openURL(page)} />
        <Button kind="quiet" title="Share this order" onPress={() => Share.share({ message: `Zillions order ${o.number}: ${page}` })} />
      </Screen>
    </ScrollView>
  );
}
