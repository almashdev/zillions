import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Share, Text, View } from 'react-native';
import { fromSite } from '../cart';
import { useUploads } from '@almash/kit/uploads';
import { chooseFile, MAX_MB } from '../design/artwork';
import { sendFile, uploads, useSaved } from '../uploads';
import { payByCard } from '../pay';
import type { OrderPage } from '../shop-api';
import { cad, cart, day, shop, siteFile, useLoad } from '../shop-session';
import { openFile } from '../portal-session';
import { DesignPictures } from '../design/Garment';
import { METHOD } from '../portal-labels';
import { useGo } from '../nav';
import { Added, Line, Loaded, Off, Rest, useSend } from '../shop-ui';
import { Button, Card, Field, H1, H2, Kicker, Note, P, Row, Screen, success, useTheme, Pair, Said } from '../ui';
import { OrderChange } from './OrderChange';
import { font, space, type } from '../theme';

const STATUS_LABEL: Record<string, string> = { new: 'Waiting for payment', paid: 'Paid', in_production: 'In production', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', refunded: 'Refunded' };
const PROOF_STATE: Record<string, string> = { sent: 'Waiting for your approval', approved: 'Approved', changes: 'You asked for changes', replaced: 'Replaced by a newer proof' };

function Pay({ t, p, reload, fallback }: { t: string; p: OrderPage; reload: () => void; fallback: () => void }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const total = cad(p.order.owed_cents);
  async function card() {
    setBusy(true); setMsg(null);
    const s = await shop.card(t);
    if (!s.ok) { setBusy(false); setMsg(s.error); if (s.code === 'refused') fallback(); else if (s.code === 'in_hand') reload(); return; }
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
      <P>Order {p.order.number}, {total} to pay. No card is charged.</P>
      {msg ? <Note kind="bad">{msg}</Note> : null}
      <Button kind="accent" title="Pay" busy={busy} onPress={() => test('pay')} />
      <Button kind="quiet" title="Decline" disabled={busy} onPress={() => test('fail')} />
    </Card>
  );
  return null;
}

function Fact({ label, value, send }: { label: string; value: string; send?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1 }}><Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.body }}>{label}</Text><Text selectable style={{ color: c.text, fontSize: type.body, fontFamily: font.bodyBold }}>{value}</Text></View>
      <Button kind="quiet" title="Copy or send" onPress={() => { void Share.share({ message: send ?? value }); }} />
    </View>
  );
}

function ETransfer({ t, e, reload }: { t: string; e: NonNullable<OrderPage['etransfer']>; reload: () => void }) {
  const go = useGo(); const send = useSend(); const [own, setOwn] = useState('');
  const act = (what: 'sent' | 'cancel') => send.run(() => shop.orderDo(t, what, what === 'sent' && own.trim() ? { answer: own.trim() } : {}), () => { success(); reload(); });
  const cancel = () => Alert.alert('Cancel this order?', 'Nothing has been charged. Do not cancel if you have already sent the money.', [{ text: 'Keep my order', style: 'cancel' }, { text: 'Yes, cancel it', style: 'destructive', onPress: () => void act('cancel') }]);
  return (
    <Card>
      <H2>Pay by Interac e-Transfer</H2>
      {e.email ? (
        <>
          <P>Open your bank app, choose Interac e-Transfer and put these details in.</P>
          <Fact label="Amount (CAD)" value={cad(e.amount_cents)} send={(e.amount_cents / 100).toFixed(2)} />
          <Fact label="Address to send to" value={e.email} />
          <Fact label="Message" value={e.reference} />
          {e.answer ? <><Fact label="Security question" value="Zillions order code" /><Fact label="Security answer" value={e.answer} /><P>Your bank asks for a security question and its answer. We need that answer to accept your payment. Keep it out of the message.</P></> : null}
          <P>1. Send the exact amount, with {e.reference} in the message so we can match it to you.</P>
          <P>2. Press the button below once it is sent. We accept it by hand, then you get a receipt by email.</P>
          {e.part_paid ? null : <P>3. We email you a proof of your artwork. We print once you approve it.</P>}
          {e.answer && !e.sent ? <Field label="Another security answer, if your bank kept one" value={own} onChangeText={setOwn} maxLength={60} autoCapitalize="none" autoCorrect={false} /> : null}
          {e.sent ? <Note kind="ok">You told us it was sent. We email your receipt when it arrives.</Note> : <Button kind="accent" title="I sent the e-Transfer" busy={send.busy} onPress={() => act('sent')} />}
        </>
      ) : <><P>Write to {e.contact ?? 'us'} with order {e.reference} and we will send you a way to pay.{e.part_paid ? '' : ' Nothing has been charged.'}</P>{e.contact ? <Button kind="quiet" title={e.contact} onPress={() => go(`mailto:${e.contact}`)} /> : null}</>}
      {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
      {e.can_cancel ? <Button kind="quiet" title="Cancel this order" disabled={send.busy} onPress={cancel} /> : null}
    </Card>
  );
}

function Timeline({ steps }: { steps: OrderPage['timeline'] }) {
  const { c } = useTheme();
  if (!steps.length) return null;
  return (
    <View accessibilityLabel="Order progress">
      {steps.map((s, i) => (
        <View key={s.key} style={{ flexDirection: 'row', gap: space.m, borderLeftWidth: 4, borderLeftColor: s.state === 'later' ? c.line : c.accent, paddingLeft: space.m, paddingVertical: space.s }}>
          <Text style={{ width: 20, color: s.state === 'later' ? c.text2 : c.text, fontFamily: font.bodyBold }}>{s.state === 'done' ? '\u2713' : i + 1}</Text>
          <View style={{ flex: 1 }}><Text style={{ color: c.text, fontFamily: font.bodyBold, fontSize: type.body }}>{s.title}{s.state === 'now' ? ' (now)' : ''}</Text><Text style={{ color: c.text2, fontSize: type.small, fontFamily: font.body }}>{s.text}</Text></View>
        </View>
      ))}
    </View>
  );
}

/** What we still need to print: each item with the artwork we have, or a button to add it. A file goes in the background, one an item. */
function Artwork({ t, items, reload }: { t: string; items: OrderPage['order']['items']; reload: () => void }) {
  const [note, setNote] = useState<string | null>(null);
  useUploads(uploads); useSaved('art:', reload);
  const groups = items.map((i) => `art:${i.id}`).join();
  useEffect(() => { const off = groups.split(',').map((g) => uploads.show(g)); return () => off.forEach((f) => f()); }, [groups]);
  async function add(id: string) {
    const f = await chooseFile();
    if (f) setNote(await sendFile(f, { group: `art:${id}`, sender: 'artwork', args: { t, item: id }, mb: MAX_MB }));
  }
  const missing = items.filter((i) => !i.has_design).length;
  return (
    <Card>
      <H2>Your artwork</H2>
      <P quiet>{missing ? `We need your artwork for ${missing === 1 ? '1 item' : `${missing} items`}. We make your proof from it.` : 'We have artwork for every item. You can swap a file until we send your proof.'}</P>
      {items.map((i) => {
        const job = uploads.group(`art:${i.id}`)[0], going = !!job && job.state !== 'refused';
        return (
          <View key={i.id} style={{ gap: space.xs }}>
            <P>{i.product_name}: {i.has_design ? 'artwork received' : 'artwork missing'}</P>
            {going ? <P quiet>Sending {job.name}{job.progress ? `, ${job.progress}%` : ''}. You can carry on.</P> : null}
            {job?.state === 'refused' ? <><Note kind="bad">{job.error ?? uploads.words.refused}</Note><Button kind="quiet" title="Try again" onPress={() => uploads.retry(job.id)} /></> : null}
            <Button kind="quiet" title={i.has_design ? 'Swap the file' : 'Add artwork'} disabled={going} onPress={() => add(i.id)} />
          </View>
        );
      })}
      {note ? <Note kind="bad">{note}</Note> : null}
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
  const placed = p?.paid || p?.mode === 'etransfer';
  useEffect(() => { if (placed) cart.done(token); }, [placed, token]);
  // back from the bank app: read the order again
  useEffect(() => { const s = AppState.addEventListener('change', (v) => { if (v === 'active') void reload(); }); return () => s.remove(); }, [reload]);
  const again = useSend();
  return (
    <Loaded busy={busy} err={err} hasData={!!p} retry={reload}>
      {p ? (() => {
        const o = p.order;
        // a proof that waits for a yes is what this person came for: it stands first
        const asked = p.proofs.some((pr) => pr.status === 'sent'), proofs = p.proofs.length > 0 ? (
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
        ) : null;
        return (
          <Screen wide onRefresh={reload}>
            <Kicker>{STATUS_LABEL[o.status] ?? o.status}</Kicker>
            <H1>Order {o.number}</H1>
            <Note kind={o.status === 'cancelled' || o.status === 'refunded' ? 'bad' : o.owed_cents > 0 ? 'warn' : 'ok'}>{p.lead}</Note>
            {o.status !== 'new' && o.owed_cents > 0 ? <P bold>Still to pay: {cad(o.owed_cents)}. The price of this order changed after you paid. The list below shows what was added.</P> : null}
            {o.credit_cents > 0 ? <P>{cad(o.credit_cents)} comes back to you, because the price of this order went down. Our team checks it and sends it the way you paid.</P> : null}
            {asked ? proofs : null}
            <Pair>
              <>
                <Pay t={token} p={p} reload={reload} fallback={() => setOff(true)} />
                {(p.mode === 'etransfer' || off) && p.etransfer ? <ETransfer t={token} e={p.etransfer} reload={reload} /> : null}
                <Timeline steps={p.timeline} />
                {p.change ? <OrderChange key={p.change.view.open?.id ?? p.change.last ?? 'ask'} t={token} info={p.change} address={o.shipping_address} reload={reload} /> : null}
                {p.artwork_open ? <Artwork t={token} items={o.items} reload={reload} /> : null}
              </>
              <>
                <Card>
                  {o.items.map((i) => (
                    <View key={i.id} style={{ gap: 2 }}>
                      <DesignPictures name={i.product_name} type={i.product_type} hex={i.hex} sides={i.sides} />
                      <Line strong label={i.product_name} value={cad(i.line_total_cents)} />
                      <Text style={{ color: c.text2, fontSize: type.small, lineHeight: 20, fontFamily: font.body }}>{[i.color, METHOD[i.print_method] ?? i.print_method, i.locations.map((l) => l.replace('_', ' ')).join(', ')].filter(Boolean).join(', ')}{'\n'}{Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(', ')} ({i.quantity} pieces){i.setup_done ? '\nSame design as before, so its setup was not charged again' : ''}</Text>
                    </View>
                  ))}
                  <Added o={o} />
                </Card>
                <Card>
                  <Line label="Subtotal" value={cad(o.subtotal_cents)} />
                  <Off o={o} />
                  <Line label="Shipping" value={o.shipping_cents === 0 ? 'Free' : cad(o.shipping_cents)} />
                  <Line label="Tax" value={cad(o.tax_cents)} />
                  <Line strong label="Total (CAD)" value={cad(o.total_cents)} />
                  <Rest o={o} />
                </Card>
                <Card>
                  <H2>Ships to</H2>
                  <P>{o.customer_name}{'\n'}{o.shipping_address.line1}{o.shipping_address.line2 ? `, ${o.shipping_address.line2}` : ''}{'\n'}{o.shipping_address.city}, {o.shipping_address.province} {o.shipping_address.postal_code}</P>
                  <H2>Delivery</H2>
                  <P>{o.status === 'new' ? 'The dates are set once the order is paid.' : o.status === 'delivered' ? 'Delivered.' : o.status === 'cancelled' || o.status === 'refunded' ? 'Nothing is on its way.' : o.expected_to ? `Expected ${day(o.expected_from)} to ${day(o.expected_to)}` : 'We will email you the delivery date.'}{o.tracking ? `\nTracking: ${o.tracking}` : ''}</P>
                  {p.tracking_url ? <Button kind="quiet" title="Follow the parcel" onPress={() => { void Linking.openURL(p.tracking_url!); }} /> : null}
                </Card>
                {o.status !== 'new' && o.items.some((i) => i.from_catalogue) ? <Button title="Order again" busy={again.busy} onPress={() => again.run(() => shop.orderDo(token, 'again'), (d) => { for (const i of d.items ?? []) cart.add(fromSite(i)); if (d.left_out) Alert.alert('Some items were left out', 'They are not in our catalogue, so ask us for a quote for those. The rest is in your cart.'); go('/cart'); })} /> : null}
                {again.msg ? <Said ok={again.msg.kind === 'ok'}>{again.msg.text}</Said> : null}
                {p.can_review ? <Button kind="quiet" title="Leave a review" onPress={() => go(`/review/${token}`)} /> : null}
                {o.status !== 'cancelled' ? <Button kind="quiet" title="Download your invoice (PDF)" onPress={() => void open(`/order/${token}/invoice`, `invoice-${o.number}`)} /> : null}
                {file ? <Note kind="bad">{file}</Note> : null}
                {asked ? null : proofs}
                <Button kind="quiet" title="All your orders" onPress={() => go('/account/orders')} />
              </>
            </Pair>
          </Screen>
        );
      })() : null}
    </Loaded>
  );
}
