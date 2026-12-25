import { useCallback, useEffect, useState } from 'react';
import { money, statusWords, type Me, type Order, type Owed } from '../api';
import { api } from '../session';
import { useGo } from '../nav';
import { PullList } from '../portal-ui';
import { Button, Card, H2, Note, P, success } from '../ui';

const DONE = ['delivered', 'cancelled', 'refunded'];
// The customer's orders, newest first. Pull a little to search, further for the filters (open, delivered).
export function Orders({ open }: { open: (number: string) => void }) {
  const go = useGo();
  const [me, setMe] = useState<Me | null>(null); const [rows, setRows] = useState<Order[] | null>(null); const [owed, setOwed] = useState<Owed | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, o] = await Promise.all([api.me(), api.orders()]);
    if (m.ok) setMe(m.data); else setErr(m.error);
    if (o.ok) { setRows(o.data.rows); setOwed(o.data.owed); setErr(null); } else setErr(o.error);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const first = me?.name?.split(' ')[0];
  return (
    <PullList<Order>
      title={first ? `Hi, ${first}` : 'Your orders'} rows={rows} load={load} rowKey={(o) => o.id} offline={err}
      match={(o, q) => `${o.number} ${o.items.map((x) => x.product_name).join(' ')}`.toLowerCase().includes(q)}
      filters={[{ id: 'open', label: 'Open orders', keep: (o) => !DONE.includes(o.status) }, { id: 'delivered', label: 'Delivered', keep: (o) => o.status === 'delivered' }]}
      empty={{ title: 'No orders yet', body: 'Design your first piece in the catalogue. Your orders, proofs and tracking show here.' }}
      header={<>
        {owed?.rows.length ? (
          <Card>
            <H2>{owed.total_cents === null ? 'Still to pay' : `Still to pay: ${money(owed.total_cents)}`}</H2>
            {owed.rows.map((r) => (
              <Card key={r.key}>
                <P bold>{r.title}: {money(r.cents)}</P>
                {r.note ? <P quiet>{r.note}</P> : null}
                {r.how ? <P quiet>{r.how}</P> : null}
                <Button kind={r.how ? 'quiet' : 'accent'} title={r.how ? 'See the order' : `Pay ${money(r.cents)}`} onPress={() => go(r.path)} />
              </Card>
            ))}
          </Card>
        ) : null}
        {me?.terms ? (
          <Card>
            <P bold>We have updated our terms</P><P quiet>{me.terms.summary}</P>
            <Button kind="quiet" title="Read the terms" onPress={() => go(me.terms!.url)} />
            <Button title="I agree" onPress={async () => { const r = await api.termsAck(me.terms!); if (r.ok) { success(); load(); } else setErr(r.error); }} />
          </Card>
        ) : null}
        {me?.data_checks.map((d) => (
          <Card key={d.code}>
            <Note kind={d.level === 'blocking' ? 'bad' : 'warn'}>{d.title}</Note><P quiet>{d.text}</P>
            <Button kind="quiet" title="Open the page to fix it" onPress={() => go(d.href ?? '/account/orders')} />
          </Card>
        ))}
        {rows && rows.length === 0 ? <Button title="Start designing" onPress={() => go('/catalog')} /> : null}
      </>}
      render={(o) => (
        <Card label={`Order ${o.number}, ${statusWords(o.status)}`} onPress={() => open(o.number)}>
          <P bold>Order {o.number}</P>
          <P quiet>{statusWords(o.status)} · {money(o.total_cents, o.currency)}</P>
          <P quiet>{o.items.map((x) => `${x.quantity} × ${x.product_name}`).join(', ')}</P>
        </Card>
      )} />
  );
}
