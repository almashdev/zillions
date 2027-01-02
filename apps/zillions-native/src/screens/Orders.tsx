import { owedTotal } from '@almash/kit/payments/owed';
import { useCallback, useEffect, useState } from 'react';
import { money, statusWords, type InvoiceLine, type Me, type Order } from '../api';
import { api } from '../session';
import { useGo } from '../nav';
import { PullList } from '../portal-ui';
import { Button, Card, Note, P, Row, success } from '../ui';

const DONE = ['delivered', 'cancelled', 'refunded'];
// The customer's orders, newest first. Pull a little to search, further for the filters (open, delivered).
export function Orders({ open }: { open: (number: string) => void }) {
  const go = useGo();
  const [me, setMe] = useState<Me | null>(null); const [rows, setRows] = useState<Order[] | null>(null); const [bills, setBills] = useState<InvoiceLine[]>([]); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [m, o, v] = await Promise.all([api.me(), api.orders(), api.invoices()]);
    if (m.ok) setMe(m.data); else setErr(m.error);
    if (v.ok) setBills(v.data.rows);
    if (o.ok) { setRows(o.data.rows); setErr(null); } else setErr(o.error);
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const owed = (rows ?? []).filter((o) => o.owed_cents > 0).map((o) => ({ key: o.id, title: o.number, cents: o.owed_cents, currency: o.currency, number: o.number, isNew: o.status === 'new' })), total = owedTotal(owed);
  const first = me?.name?.split(' ')[0];
  return (
    <PullList<Order>
      title={first ? `Hi, ${first}` : 'Your orders'} rows={rows} load={load} rowKey={(o) => o.id} offline={err}
      match={(o, q) => `${o.number} ${o.items.map((x) => x.product_name).join(' ')}`.toLowerCase().includes(q)}
      filters={[{ id: 'open', label: 'Open orders', keep: (o) => !DONE.includes(o.status) }, { id: 'delivered', label: 'Delivered', keep: (o) => o.status === 'delivered' }]}
      empty={{ title: 'No orders yet', body: 'Design your first piece in the catalogue. Your orders, proofs and tracking show here.' }}
      header={<>
        {me?.terms ? (
          <Card>
            <P bold>We have updated our terms</P><P quiet>{me.terms.summary}</P>
            <Button kind="quiet" title="Read the terms" onPress={() => go(me.terms!.url)} />
            <Button title="I agree" onPress={async () => { const r = await api.termsAck(me.terms!); if (r.ok) { success(); load(); } else setErr(r.error); }} />
          </Card>
        ) : null}
        {owed.length ? (
          <Card>
            <P bold>Still to pay{total ? `: ${money(total.cents, total.currency)}` : ''}</P>
            <P quiet>{owed.some((o) => o.isNew) ? 'We start on an order once it is paid.' : 'The price changed after you paid.'}</P>
            {owed.map((o) => <Button key={o.key} title={`Pay ${money(o.cents, o.currency)} for ${o.number}`} onPress={() => open(o.number)} />)}
          </Card>
        ) : null}
        {bills.length ? (
          <Card>
            <P bold>Invoices</P>
            {bills.map((v) => <Row key={v.token} title={`Invoice ${v.number}`} detail={v.words} trailing={money(v.total_cents, 'CAD')} onPress={() => go(`/invoice/${v.token}`)} />)}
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
