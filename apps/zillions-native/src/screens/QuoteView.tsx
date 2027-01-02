import { withPostal } from '../postal';
import { useEffect, useState } from 'react';
import type { Buyer, PublicQuote, QuoteListRow, Totals } from '../shop-api';
import { cad, day, shop, useLoad } from '../shop-session';
import { useGo } from '../nav';
import { Choices, Line, Loaded, useSend } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, H2, P, Screen, Pair, Said } from '../ui';

const METHOD: Record<string, string> = { screen_print: 'Screen printing', embroidery: 'Embroidery', dtf: 'DTF transfer', dtg: 'DTG print' };
const emptyAddress: Buyer['address'] = { line1: '', line2: '', city: '', province: 'ON', postal_code: '' };

function Answer({ q, t, provinces, payOnly, off, reload }: { q: PublicQuote; t: string; provinces: Array<{ code: string; name: string }>; payOnly: boolean; off: boolean; reload: () => void }) {
  const go = useGo();
  const [f, setF] = useState({ name: q.customer_name, phone: '', reason: '' }); const [a, setA] = useState(emptyAddress);
  const [totals, setTotals] = useState<Totals | null>(null); const [declining, setDeclining] = useState(false); const [declined, setDeclined] = useState(false);
  const send = useSend();
  useEffect(() => {
    if (payOnly) return;
    let live = true;
    shop.quoteTotals(t, a.province).then((r) => { if (live) setTotals(r.ok ? r.data.totals : null); });
    return () => { live = false; };
  }, [t, q.version, a.province, payOnly]);
  const approve = () => send.run(() => shop.quoteApprove(t, { version: q.version, name: f.name, phone: f.phone, address: a }), (d) => go(d.order_token ? `/order/${d.order_token}` : '/'));
  if (declined) return <P>Thank you for telling us. The quote is closed. If you change your mind, open this link again.</P>;
  // the price changed while this page was open: one press shows the new one, and what was typed stays
  const changed = send.msg?.kind === 'bad' && /changed|no longer open/.test(send.msg.text) ? <Button kind="quiet" title="Show the quote as it is now" onPress={() => { send.setMsg(null); reload(); }} /> : null;
  if (payOnly) return (
    <Card>
      <P>You approved this quote. The order is waiting for payment.</P>
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}{changed}
      <Button kind="accent" title={off ? 'See how to pay' : 'Pay now'} busy={send.busy} onPress={approve} />
    </Card>
  );
  return (
    <>
      <Card>
        <H2>{off ? 'Approve this quote' : 'Approve and pay'}</H2>
        <P quiet>Tell us where to ship. Shipping and tax are added for your province, {off ? 'then the next page shows how to pay by Interac e-Transfer.' : "then you pay in the payment provider's secure card form."}</P>
        <Field label="Name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoComplete="name" />
        <Field label="Mobile (optional)" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" autoComplete="tel" />
        <Field label="Street address" value={a.line1} onChangeText={(v) => setA({ ...a, line1: v })} autoComplete="street-address" />
        <Field label="Unit or suite (optional)" value={a.line2} onChangeText={(v) => setA({ ...a, line2: v })} />
        <Field label="Postal code" value={a.postal_code} onChangeText={(v) => setA(withPostal(a, v))} autoCapitalize="characters" maxLength={10} />
        <Field label="City" value={a.city} onChangeText={(v) => setA({ ...a, city: v })} />
        <Choices label="Province" options={provinces.map((p) => ({ value: p.code, label: p.name }))} value={a.province} onChange={(v) => setA({ ...a, province: v })} />
        {totals ? (
          <>
            <Line label="Shipping" value={totals.shipping_cents === 0 ? 'Free' : cad(totals.shipping_cents)} />
            <Line label={`Tax (${totals.tax_rate_bps / 100}%)`} value={cad(totals.tax_cents)} />
            <Line strong label="Total (CAD)" value={cad(totals.total_cents)} />
          </>
        ) : null}
        {send.msg && !declining ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}{declining ? null : changed}
        <Button kind="accent" title={off ? 'Approve the quote' : 'Approve and pay'} busy={send.busy && !declining} onPress={approve} />
      </Card>
      <Card>
        {declining ? (
          <>
            <Field label="Why not? (optional)" value={f.reason} onChangeText={(v) => setF({ ...f, reason: v })} multiline maxLength={1000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
            {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
            <Button title="Decline this quote" busy={send.busy} onPress={() => send.run(() => shop.quoteDecline(t, f.reason), () => setDeclined(true))} />
          </>
        ) : <Button kind="quiet" title="Decline this quote" onPress={() => setDeclining(true)} />}
      </Card>
    </>
  );
}

/** A closed quote, asked for again in one tap. */
function Again({ t, asked }: { t: string; asked: boolean }) {
  const send = useSend(); const [said, setSaid] = useState(asked ? 'You asked for this quote again. We look at it and email it to you, on this same link.' : null);
  if (said) return <Said ok>{said}</Said>;
  return <>{send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}<Button kind="accent" title="Ask for this quote again" busy={send.busy} onPress={() => send.run(() => shop.quoteAgain(t), (d) => setSaid(d.message))} /></>;
}

/** One line of the quote: the team fills in its sizes by link, or the list that is already running opens. */
function LineSizes({ t, line, list }: { t: string; line: number; list: QuoteListRow | null }) {
  const go = useGo(); const send = useSend();
  return (
    <>
      {list?.used_sizes ? <P quiet>Sizes: {Object.entries(list.used_sizes).map(([s, n]) => `${s} x ${n}`).join(', ')}</P> : null}
      <Button kind="quiet" title={list ? `Team sizes: ${list.pieces} of ${list.target} in` : 'Collect sizes from your team'} busy={send.busy}
        onPress={() => { if (list) go(`/sizes/manage/${list.manage_token}`); else void send.run(() => shop.sizesMake({ quote: t, line }), (d) => go(`/sizes/manage/${d.manage_token}`)); }} />
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
    </>
  );
}

// The site's /q/[token]: a staff quote opened by the link in the email. Only the person with the link sees it. Approve with a
// shipping address and pay (shipping and tax by province), or decline with a reason.
export function QuoteView({ token }: { token: string }) {
  const go = useGo();
  const { data, err, busy, reload } = useLoad(() => shop.quote(token), [token]);
  const q = data?.quote;
  return (
    <Loaded busy={busy} err={err} hasData={!!data} retry={reload}>
      {data && q ? (
        <Screen wide>
          <Kicker>Quote {q.number}</Kicker>
          <H1>Your quote</H1>
          <P>Prepared for {q.customer_name}.{q.status === 'sent' ? ` Open until ${day(q.expires_at)}.` : ''}</P>
          <Pair>
            <>
              <Card>
                {q.lines.map((l, i) => (
                  <Card key={i}>
                    <Line strong label={l.description} value={cad(l.line_total_cents)} />
                    <P quiet>{METHOD[l.print_method] ?? l.print_method}</P>
                    <P quiet>{l.quantity} {l.quantity === 1 ? 'piece' : 'pieces'}, {cad(l.unit_cents)} each{l.setup_cents ? `, plus ${cad(l.setup_cents)} setup` : ''}</P>
                    {q.status === 'sent' || q.status === 'approved' ? <LineSizes t={token} line={i} list={data.lists.find((x) => x.line_no === i) ?? null} /> : null}
                  </Card>
                ))}
                <Line label="Subtotal" value={cad(q.subtotal_cents)} />
                {q.discount_cents > 0 ? <Line label="Discount" value={`-${cad(q.discount_cents)}`} /> : null}
              </Card>
            </>
            <>
              {q.note ? <Card><P>{q.note}</P></Card> : null}
              {q.status === 'sent' ? <Answer q={q} t={token} provinces={data.provinces} payOnly={false} off={data.etransfer} reload={reload} /> : null}
              {!data.closed && q.status === 'approved' && q.order_paid && q.order_token ? <><P>You approved and paid this quote.{q.order_due_cents ? ' The price changed since.' : ''}</P><Button title={q.order_due_cents ? `See your order and pay ${cad(q.order_due_cents)}` : 'Follow your order'} onPress={() => go(`/order/${q.order_token}`)} /></> : null}
              {!data.closed && q.status === 'approved' && !q.order_paid ? <Answer q={q} t={token} provinces={[]} payOnly off={data.etransfer} reload={reload} /> : null}
              {data.closed ? <><P>{data.closed}</P><Again t={token} asked={q.asked_again} /><Button kind="quiet" title="Ask for a new quote" onPress={() => go('/quote')} /></> : null}
            </>
          </Pair>
        </Screen>
      ) : null}
    </Loaded>
  );
}
