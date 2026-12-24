import { useEffect, useState } from 'react';
import type { Buyer, PublicQuote, Totals } from '../shop-api';
import { cad, day, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Choices, Line, Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, H2, Note, P, Screen } from '../ui';

const METHOD: Record<string, string> = { screen_print: 'Screen printing', embroidery: 'Embroidery', dtf: 'DTF transfer', dtg: 'DTG print' };
const emptyAddress: Buyer['address'] = { line1: '', line2: '', city: '', province: 'ON', postal_code: '' };

function Answer({ q, t, provinces, payOnly }: { q: PublicQuote; t: string; provinces: Array<{ code: string; name: string }>; payOnly: boolean }) {
  const go = useGo();
  const [f, setF] = useState({ name: q.customer_name, phone: '', reason: '' }); const [a, setA] = useState(emptyAddress);
  const [totals, setTotals] = useState<Totals | null>(null); const [declining, setDeclining] = useState(false); const [declined, setDeclined] = useState(false);
  const send = useSend();
  useEffect(() => {
    if (payOnly) return;
    let live = true;
    shop.quoteTotals(t, a.province).then((r) => { if (live) setTotals(r.ok ? r.data.totals : null); });
    return () => { live = false; };
  }, [t, a.province, payOnly]);
  const approve = () => send.run(() => shop.quoteApprove(t, { name: f.name, phone: f.phone, address: a }), (d) => go(d.order_token ? `/order/${d.order_token}` : '/'));
  if (declined) return <P>Thank you for telling us. The quote is closed. You can ask for a new one at any time.</P>;
  if (payOnly) return (
    <Card>
      <P>You approved this quote. The order is waiting for payment.</P>
      {send.msg ? <Note kind={send.msg.kind}>{send.msg.text}</Note> : null}
      <Button kind="accent" title="Pay now" busy={send.busy} onPress={approve} />
    </Card>
  );
  return (
    <>
      <Card>
        <H2>Approve and pay</H2>
        <P quiet>Tell us where to ship. Shipping and tax are added for your province, then you pay in the payment provider's secure card form.</P>
        <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" />
        <Field label="Mobile (optional)" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" autoComplete="tel" />
        <Field label="Street address" value={a.line1} onChangeText={(v) => setA({ ...a, line1: v })} autoComplete="street-address" />
        <Field label="Unit or suite (optional)" value={a.line2} onChangeText={(v) => setA({ ...a, line2: v })} />
        <Field label="City" value={a.city} onChangeText={(v) => setA({ ...a, city: v })} />
        <Choices label="Province" options={provinces.map((p) => ({ value: p.code, label: p.name }))} value={a.province} onChange={(v) => setA({ ...a, province: v })} />
        <Field label="Postal code" value={a.postal_code} onChangeText={(v) => setA({ ...a, postal_code: v })} autoCapitalize="characters" maxLength={10} />
        {totals ? (
          <>
            <Line label="Shipping" value={totals.shipping_cents === 0 ? 'Free' : cad(totals.shipping_cents)} />
            <Line label={`Tax (${totals.tax_rate_bps / 100}%)`} value={cad(totals.tax_cents)} />
            <Line strong label="Total (CAD)" value={cad(totals.total_cents)} />
          </>
        ) : null}
        {send.msg && !declining ? <Note kind={send.msg.kind}>{send.msg.text}</Note> : null}
        <Button kind="accent" title="Approve and pay" busy={send.busy && !declining} onPress={approve} />
      </Card>
      <Card>
        {declining ? (
          <>
            <Field label="Why not? (optional)" value={f.reason} onChangeText={(v) => setF({ ...f, reason: v })} multiline maxLength={1000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
            {send.msg ? <Note kind={send.msg.kind}>{send.msg.text}</Note> : null}
            <Button title="Decline this quote" busy={send.busy} onPress={() => send.run(() => shop.quoteDecline(t, f.reason), () => setDeclined(true))} />
          </>
        ) : <Button kind="quiet" title="Decline this quote" onPress={() => setDeclining(true)} />}
      </Card>
    </>
  );
}

// The site's /q/[token]: a staff quote opened by the link in the email. Only the person with the link sees it. Approve with a
// shipping address and pay (shipping and tax by province), or decline with a reason.
export function QuoteView({ token }: { token: string }) {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.quote(token), [token]);
  const q = data?.quote;
  const closed: Record<string, string> = q ? {
    expired: `This quote expired on ${day(q.expires_at)}. Prices may have changed since. Ask us for a new one and we will send it the same day.`,
    declined: 'You declined this quote. If you change your mind, ask us for a new one.',
    withdrawn: 'We withdrew this quote. Ask us for a new one, or reply to our email.'
  } : {};
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data && q ? (
        <Screen>
          <Kicker>Quote {q.number}</Kicker>
          <H1>Your quote</H1>
          <P>Prepared for {q.customer_name}.{q.status === 'sent' ? ` Open until ${day(q.expires_at)}.` : ''}</P>
          <Card>
            {q.lines.map((l, i) => (
              <Card key={i}>
                <Line strong label={l.description} value={cad(l.line_total_cents)} />
                <P quiet>{METHOD[l.print_method] ?? l.print_method}</P>
                <P quiet>{l.quantity} pieces, {cad(l.unit_cents)} each, {l.setup_cents ? `setup ${cad(l.setup_cents)}` : 'no setup fee'}</P>
              </Card>
            ))}
            <Line label="Subtotal" value={cad(q.subtotal_cents)} />
            {q.discount_cents > 0 ? <Line label="Discount" value={`-${cad(q.discount_cents)}`} /> : null}
          </Card>
          {q.note ? <Card><P>{q.note}</P></Card> : null}
          {q.status === 'sent' ? <Answer q={q} t={token} provinces={data.provinces} payOnly={false} /> : null}
          {q.status === 'approved' && q.order_paid && q.order_token ? <><P>You approved and paid this quote.</P><Button title="Follow your order" onPress={() => go(`/order/${q.order_token}`)} /></> : null}
          {q.status === 'approved' && !q.order_paid ? <Answer q={q} t={token} provinces={[]} payOnly /> : null}
          {closed[q.status] ? <><P>{closed[q.status]}</P><Button kind="quiet" title="Ask for a quote" onPress={() => go('/quote')} /></> : null}
        </Screen>
      ) : null}
    </Loaded>
  );
}
