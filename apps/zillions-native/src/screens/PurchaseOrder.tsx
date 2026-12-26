import { useState } from 'react';
import { shop, cad, useLoad } from '../shop-session';
import { Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, H2, P, Row, Screen, Said } from '../ui';

function Step({ t, step, onDone }: { t: string; step: 'confirm' | 'shipped' | 'problem'; onDone: () => void }) {
  const [f, setF] = useState<Record<string, string>>({}); const send = useSend(f);
  const set = (k: string) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const label = { confirm: 'Confirm the order', shipped: 'Save the tracking', problem: 'Report the problem' }[step];
  return (
    <Card>
      {step === 'confirm' ? <><Field label="Arrives at the shop on (YYYY-MM-DD)" value={f.expected_on ?? ''} onChangeText={set('expected_on')} maxLength={10} keyboardType="numbers-and-punctuation" /><Field label="Your order number" value={f.provider_ref ?? ''} onChangeText={set('provider_ref')} /></> : null}
      {step === 'shipped' ? <><Field label="Carrier" value={f.carrier ?? ''} onChangeText={set('carrier')} /><Field label="Tracking number" value={f.tracking ?? ''} onChangeText={set('tracking')} /></> : null}
      {step === 'problem' ? <Field label="What is the problem (for example, which size is out of stock)" value={f.note ?? ''} onChangeText={set('note')} multiline maxLength={2000} style={{ minHeight: 96, textAlignVertical: 'top' }} /> : null}
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      <Button kind={step === 'problem' ? 'quiet' : 'accent'} title={label} busy={send.busy} onPress={() => send.run(() => shop.poAct(t, step, f), (d) => { send.setMsg({ kind: 'ok', text: d.message }); onDone(); })} />
    </Card>
  );
}

// The site's /po/[token]: a blanks provider's view of one purchase order, opened by the link in the email (no sign-in: the
// link is the key). Confirm it, add tracking when it ships, or report a problem.
export function PurchaseOrder({ token }: { token: string }) {
  const { data, err, busy, reload } = useLoad(() => shop.po(token), [token]);
  const po = data?.po; const t = po?.ship_to;
  const open = po ? !['received', 'cancelled'].includes(po.status) : false;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {po && t ? (
        <Screen>
          <Kicker>Zillions purchase order</Kicker>
          <H1>{po.number}</H1>
          <P>For {po.provider_name}. Status: {data!.status_label}{po.provider_ref ? `. Your ref ${po.provider_ref}` : ''}{po.tracking ? `. Tracking ${po.carrier ?? ''} ${po.tracking}` : ''}.</P>
          <Card>
            {po.lines.map((l, i) => <Row key={i} title={l.provider_sku ?? l.style} detail={`${l.color}, size ${l.size}`} trailing={`${l.qty} x ${cad(l.cost_cents)}`} />)}
            <Row title="Total" trailing={cad(po.total_cents)} />
          </Card>
          <H2>Ship to</H2>
          <P>{[t.name, t.contact, t.line1, t.line2, t.city, t.province, t.postal_code, t.phone].filter(Boolean).join(', ')}</P>
          {open ? (
            <>
              {po.status === 'sent' ? <><H2>Confirm</H2><Step t={token} step="confirm" onDone={reload} /></> : null}
              <H2>Shipped</H2><Step t={token} step="shipped" onDone={reload} />
              <H2>A problem</H2><Step t={token} step="problem" onDone={reload} />
            </>
          ) : <P>This purchase order is {data!.status_label.toLowerCase()}. Thank you.</P>}
        </Screen>
      ) : null}
    </Loaded>
  );
}
