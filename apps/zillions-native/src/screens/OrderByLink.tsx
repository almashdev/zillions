import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { payByCard } from '../pay';
import type { OrderPage } from '../shop-api';
import { cad, cart, day, shop, siteFile, useLoad } from '../shop-session';
import { openFile } from '../portal-session';
import { useGo } from '../nav';
import { Line, Loaded } from '../shop-ui';
import { Button, Card, H1, H2, Kicker, Note, P, Row, Screen, success, useTheme } from '../ui';
import { font, space, type } from '../theme';

const STATUS_LABEL: Record<string, string> = { new: 'Waiting for payment', paid: 'Paid', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded' };
const STEPS = ['paid', 'in_production', 'shipped', 'delivered'];
const PROOF_STATE: Record<string, string> = { sent: 'Waiting for your approval', approved: 'Approved', changes: 'You asked for changes', replaced: 'Replaced by a newer proof' };

function Pay({ t, p, reload, fallback }: { t: string; p: OrderPage; reload: () => void; fallback: () => void }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const total = cad(p.order.total_cents);
  async function card() {
    setBusy(true); setMsg(null);
    const s = await shop.card(t);
    if (!s.ok) { setBusy(false); setMsg(s.error); if (s.code === 'refused') fallback(); return; }
    const r = await payByCard(s.data);
    if (r.status === 'cancelled') { setBusy(false); setMsg('The payment window was closed. Nothing was charged.'); return; }
    if (r.status === 'error') { setBusy(false); setMsg(r.message); return; }
    const done = await shop.settle(t);
    setBusy(false);
    if (done.ok) { success(); reload(); } else setMsg(done.error);
  }
  async function test(outcome: 'pay' | 'fail') {
    setBusy(true); setMsg(null);
    const r = await shop.testPay(t, outcome);
    setBusy(false);
    if (!r.ok) setMsg(r.error); else if (outcome === 'fail') setMsg('The test card was declined.'); else { success(); reload(); }
  }
  if (p.mode === 'card') return (
    <Card>
      <H2>Pay by card</H2>
      <P quiet>Your card details open in our payment partner's secure form when you press the button. Apple Pay and Google Pay work too.</P>
      {msg ? <Note kind="bad">{msg}</Note> : null}
      <Button kind="accent" title={`Pay ${total}`} busy={busy} onPress={card} />
    </Card>
  );
  if (p.mode === 'test') return (
    <Card>
      <H2>Test payment</H2>
      <P>Order {p.order.number}, total {total}. No card is charged.</P>
      {msg ? <Note kind="bad">{msg}</Note> : null}
      <Button kind="accent" title="Pay" busy={busy} onPress={() => test('pay')} />
      <Button kind="quiet" title="Decline" disabled={busy} onPress={() => test('fail')} />
    </Card>
  );
  return null;
}

function ETransfer({ e }: { e: NonNullable<OrderPage['etransfer']> }) {
  const go = useGo();
  return (
    <Card>
      <H2>Pay by Interac e-Transfer</H2>
      <P>Card payments are paused for a short while. Your order is saved and starts as soon as the payment arrives.</P>
      {e.steps ? e.steps.map((s, i) => <P key={s}>{i + 1}. {s}</P>)
        : <><P>Write to {e.contact ?? 'us'} with order {e.reference} and we will send you a way to pay. Nothing has been charged.</P>{e.contact ? <Button kind="quiet" title={e.contact} onPress={() => go(`mailto:${e.contact}`)} /> : null}</>}
    </Card>
  );
}

// The site's /order/[token]: the page the payment ends on and the emails link to. Pay by card in the provider's own sheet
// (or Interac e-Transfer steps when cards are off), follow the order, see proofs and download the invoice.
export function OrderByLink({ token }: { token: string }) {
  const { c } = useTheme(); const go = useGo();
  const { data: p, err, busy, reload } = useLoad(() => shop.order(token), [token]);
  const [off, setOff] = useState(false); const [asking, setAsking] = useState<number | null>(null); const [pmsg, setPmsg] = useState<string | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const open = async (path: string, name: string) => { setFile(await openFile({ url: siteFile(path)! }, name)); };
  useEffect(() => { if (p?.paid) cart.clear(); }, [p?.paid]);
  return (
    <Loaded busy={busy} err={err} hasData={!!p} retry={reload}>
      {p ? (() => {
        const o = p.order; const at = STEPS.indexOf(o.status);
        const lead = o.status === 'new' ? (p.mode === 'etransfer' ? 'Your order is saved and waits for your e-Transfer.' : p.mode === 'card' ? 'Your order is saved. Pay by card below to start it.' : 'We are waiting for your payment to finish. This page updates when it does.') : p.paid ? 'Thank you. Your receipt is on its way to your email.' : 'This order was cancelled.';
        return (
          <Screen onRefresh={reload}>
            <Kicker>{STATUS_LABEL[o.status] ?? o.status}</Kicker>
            <H1>Order {o.number}</H1>
            <Note kind={p.paid ? 'ok' : o.status === 'new' ? 'warn' : 'bad'}>{lead}</Note>
            <Pay t={token} p={p} reload={reload} fallback={() => setOff(true)} />
            {(p.mode === 'etransfer' || off) && p.etransfer ? <ETransfer e={p.etransfer} /> : null}
            {at >= 0 ? (
              <View accessibilityLabel="Order progress" style={{ flexDirection: 'row', gap: space.s }}>
                {STEPS.map((s, i) => <View key={s} accessibilityState={{ selected: i === at }} style={{ flex: 1, borderTopWidth: 4, borderTopColor: i <= at ? c.accent : c.line, paddingTop: space.xs }}><Text style={{ fontSize: type.tiny, fontFamily: font.sub, color: i <= at ? c.text : c.text2 }}>{STATUS_LABEL[s]}</Text></View>)}
              </View>
            ) : null}
            <Card>
              {o.items.map((i) => (
                <View key={i.id} style={{ gap: 2 }}>
                  <Line strong label={i.product_name} value={cad(i.line_total_cents)} />
                  <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 20, fontFamily: font.body }}>{i.color}, {i.print_method.replace('_', ' ')}, {i.locations.map((l) => l.replace('_', ' ')).join(', ')}{'\n'}{Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(', ')} ({i.quantity} pieces)</Text>
                </View>
              ))}
            </Card>
            <Card>
              <Line label="Subtotal" value={cad(o.subtotal_cents)} />
              {o.discount_cents > 0 ? <Line label={`Discount${o.promo_code ? ` (${o.promo_code})` : ''}`} value={`-${cad(o.discount_cents)}`} /> : null}
              <Line label="Shipping" value={o.shipping_cents === 0 ? 'Free' : cad(o.shipping_cents)} />
              <Line label="Tax" value={cad(o.tax_cents)} />
              <Line strong label="Total (CAD)" value={cad(o.total_cents)} />
              {o.refunded_cents > 0 ? <Line label="Refunded" value={cad(o.refunded_cents)} /> : null}
            </Card>
            <Card>
              <H2>Ships to</H2>
              <P>{o.customer_name}{'\n'}{o.shipping_address.line1}{o.shipping_address.line2 ? `, ${o.shipping_address.line2}` : ''}{'\n'}{o.shipping_address.city}, {o.shipping_address.province} {o.shipping_address.postal_code}</P>
              <H2>Delivery</H2>
              <P>{o.expected_to ? `Expected ${day(o.expected_from)} to ${day(o.expected_to)}` : 'We will email you the delivery date.'}{o.tracking ? `\nTracking: ${o.tracking}` : ''}</P>
            </Card>
            {file ? <Note kind="bad">{file}</Note> : null}
            {p.paid ? <Button kind="quiet" title="Download your invoice (PDF)" onPress={() => open(`/order/${token}/invoice`, `invoice-${o.number}`)} /> : null}
            {p.proofs.length > 0 ? (
              <>
                <H2>Artwork proofs</H2>
                {pmsg ? <Note kind="bad">{pmsg}</Note> : null}
                {p.proofs.map((pr) => (
                  <Card key={pr.id}>
                    <P>Proof {pr.version}: {PROOF_STATE[pr.status] ?? pr.status}{pr.decided_at ? `, ${day(pr.decided_at)}` : ''}</P>
                    {pr.note ? <P quiet>{pr.note}</P> : null}
                    {pr.changes_note ? <P quiet>Your changes: {pr.changes_note}</P> : null}
                    <Row title={`See proof ${pr.version}`} onPress={() => open(`/order/${token}/files/${pr.document_id}`, `proof-${pr.version}`)} />
                    {pr.signed_document_id ? <Row title="Signed approval (PDF)" onPress={() => open(`/order/${token}/files/${pr.signed_document_id}`, `approval-${pr.version}`)} /> : null}
                    {pr.status === 'sent' ? <Button title="Review and approve" busy={asking === pr.version} onPress={async () => { setAsking(pr.version); setPmsg(null); const r = await shop.freshProof(token); setAsking(null); if (r.ok) go(`/sign/${r.data.sign_token}`); else setPmsg(r.error); }} /> : null}
                  </Card>
                ))}
              </>
            ) : null}
            <Button kind="quiet" title={o.status === 'new' ? 'Return to your cart' : 'Sign in to see all your orders'} onPress={() => go(o.status === 'new' ? '/cart' : '/account/login')} />
          </Screen>
        );
      })() : null}
    </Loaded>
  );
}
