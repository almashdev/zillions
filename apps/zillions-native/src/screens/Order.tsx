import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { money, statusWords } from '../api';
import type { Claim, OrderExtras, OrderFull, Proof } from '../portal-api';
import { openFile, portal, takePhoto } from '../portal-session';
import { DesignPictures } from '../design/Garment';
import { useGo } from '../nav';
import { CLAIM_KIND, CLAIM_STATUS, METHOD, ORDER_STEPS, PROOF_STATE } from '../portal-labels';
import { Loaded, longDay, Msg, Pick, Pull, useAct, useLoad } from '../portal-ui';
import { SITE } from '../session';
import { Line, Steps } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, H2, Note, P, Pair } from '../ui';
import { space } from '../theme';

// An order as the site's order page shows it: progress, items, totals, where it ships, the invoice, the artwork proofs
// (review and approve here) and, once shipped, the problem report with photos (site: /account/orders/[id]).
export function Order({ number }: { number: string }) {
  const go = useGo();
  const fn = useCallback(async () => {
    const [o, x] = await Promise.all([portal.orderFull(number), portal.orderExtras(number)]);
    return o.ok ? (x.ok ? { ok: true as const, data: { o: o.data, x: x.data } } : x) : o;
  }, [number]);
  const { data, err, load } = useLoad(fn);
  const [file, setFile] = useState<string | null>(null);
  const open = async (r: ReturnType<typeof portal.invoice>, name: string) => { setFile(await openFile(r, name)); };
  const o = data?.o; const x = data?.x;
  const at = o ? ORDER_STEPS.findIndex(([k]) => k === o.status) : -1;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull wide onRefresh={load}>
        <Kicker>{o ? statusWords(o.status) : ''}</Kicker>
        <H1>Order {number}</H1>
        {o && at >= 0 ? <Steps steps={ORDER_STEPS.map(([, t]) => t)} at={at} /> : null}
        <Pair>
          <>
            {o ? <Summary o={o} /> : null}
          </>
          <>
            {file ? <Note kind="bad">{file}</Note> : null}
            {o?.token ? <Button title={o.status === 'new' ? 'See how to pay' : 'Timeline, artwork and order again'} onPress={() => go(`/order/${o.token}`)} /> : null}
            {x?.invoice ? <Button kind="quiet" title="Download your invoice (PDF)" onPress={() => open(portal.invoice(number), `invoice-${number}.pdf`)} /> : null}
            {x && x.proofs.length > 0 ? <Proofs number={number} proofs={x.proofs} open={open} reload={load} /> : null}
            {x?.shipped ? <Problems number={number} x={x} reload={load} /> : null}
            <Button kind="quiet" title="Share this order" onPress={() => Share.share({ message: `Zillions order ${number}: ${SITE}/account/orders/${encodeURIComponent(number)}` })} />
            <Button kind="quiet" title="Your orders" onPress={() => go('/account/orders')} />
          </>
        </Pair>
      </Pull>
    </Loaded>
  );
}

function Summary({ o }: { o: OrderFull }) {
  const a = o.shipping_address;
  return (
    <>
      <Card>
        {o.items.map((i) => (
          <View key={i.id} style={{ gap: 2 }}>
            <DesignPictures name={i.product_name} type={i.product_type} hex={i.hex} sides={i.sides} />
            <Line strong label={`${i.quantity} × ${i.product_name}`} value={money(i.line_total_cents)} />
            <P quiet>{i.color}, {METHOD[i.print_method] ?? i.print_method}, {i.locations.map((l) => l.replace('_', ' ')).join(', ')}{'\n'}{Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(', ')}</P>
          </View>
        ))}
      </Card>
      <Card>
        <Line label="Subtotal" value={money(o.subtotal_cents)} />
        {o.discount_cents > 0 ? <Line label={`Discount${o.promo_code ? ` (${o.promo_code})` : ''}`} value={`-${money(o.discount_cents)}`} /> : null}
        <Line label="Shipping" value={o.shipping_cents === 0 ? 'Free' : money(o.shipping_cents)} />
        <Line label="Tax" value={money(o.tax_cents)} />
        <Line strong label="Total (CAD)" value={money(o.total_cents)} />
        {o.refunded_cents > 0 ? <Line label="Refunded" value={money(o.refunded_cents)} /> : null}
      </Card>
      <Card>
        <H2>Ships to</H2>
        <P>{o.customer_name}{'\n'}{a.line1}{a.line2 ? `, ${a.line2}` : ''}{'\n'}{a.city}, {a.province} {a.postal_code}</P>
        <H2>Delivery</H2>
        <P>{o.expected_to ? `Expected ${longDay(o.expected_from)} to ${longDay(o.expected_to)}` : 'We will email you the delivery date.'}{o.tracking ? `\nTracking: ${o.tracking}` : ''}</P>
      </Card>
    </>
  );
}

function Proofs({ number, proofs, open, reload }: { number: string; proofs: Proof[]; open: (r: ReturnType<typeof portal.invoice>, name: string) => Promise<void>; reload: () => void }) {
  const go = useGo(); const act = useAct();
  return (
    <>
      <H2>Artwork proofs</H2>
      {proofs.map((p) => (
        <Card key={p.id}>
          <P>Proof {p.version}: {PROOF_STATE[p.status] ?? p.status}{p.decided_at ? `, ${longDay(p.decided_at)}` : ''}</P>
          {p.note ? <P>{p.note}</P> : null}
          {p.changes_note ? <P quiet>Your changes: {p.changes_note}</P> : null}
          <Button kind="quiet" title={`See proof ${p.version}`} onPress={() => open(portal.orderFile(number, p.document_id), p.filename ?? `proof-${p.version}.pdf`)} />
          {p.signed_document_id ? <Button kind="quiet" title="Signed approval (PDF)" onPress={() => open(portal.orderFile(number, p.signed_document_id!), `approval-${p.version}.pdf`)} /> : null}
          {p.status === 'sent' ? <Button title="Review and approve" busy={act.busy} onPress={async () => { const r = await act.run(() => portal.proofLink(number)); if (r.ok) { go(`/sign/${r.data.token}`); reload(); } }} /> : null}
        </Card>
      ))}
      <Msg m={act.msg} />
    </>
  );
}

function Problems({ number, x, reload }: { number: string; x: OrderExtras; reload: () => void }) {
  const act = useAct();
  const [kind, setKind] = useState(''); const [note, setNote] = useState(''); const [sizes, setSizes] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState<Array<{ uri: string; name: string; type: string }>>([]); const [pic, setPic] = useState<string | null>(null);
  async function add(library: boolean) {
    if (photos.length >= 6) { setPic('Add up to 6 photos.'); return; }
    const r = await takePhoto({ library });
    setPic(r.problem);
    if (r.upload) setPhotos((p) => [...p, r.upload!]);
  }
  async function send() {
    if (!kind) { act.setMsg({ kind: 'bad', text: 'Choose what went wrong.' }); return; }
    if (note.trim().length < 10) { act.setMsg({ kind: 'bad', text: 'Tell us what happened, in a sentence or two.' }); return; }
    const f: Record<string, string> = { kind, note };
    for (const [z, v] of Object.entries(sizes)) if (v.trim()) f[`size_${z}`] = v.trim();
    const r = await act.run(() => portal.claim(number, f, photos));
    if (r.ok) { setKind(''); setNote(''); setSizes({}); setPhotos([]); reload(); }
  }
  return (
    <>
      <H2>Something not right?</H2>
      {x.claims.map((c: Claim) => (
        <Card key={c.number}>
          <P>Report {c.number}: {CLAIM_KIND[c.kind] ?? c.kind}{c.pieces > 0 ? `, ${c.pieces} pieces` : ''}. {CLAIM_STATUS[c.status] ?? c.status}.</P>
          {c.resolution ? <P>{c.resolution}</P> : null}
          {c.tracking ? <P quiet>Reprint tracking: {c.tracking}</P> : null}
          <P quiet>Sent {longDay(c.created_at)}</P>
        </Card>
      ))}
      {x.can_report ? (
        <Card>
          <P>If a print is off, something arrived damaged or pieces are missing, tell us here with a photo. We reply within one business day, and a print problem on our side is reprinted at no cost to you.</P>
          <Pick label="What went wrong" value={kind} options={Object.entries(CLAIM_KIND)} onChange={setKind} />
          <P quiet>Pieces affected, by size (leave empty if it is the whole order)</P>
          {x.sizes.map((z) => <Field key={z} label={z} value={sizes[z] ?? ''} onChangeText={(v) => setSizes((s) => ({ ...s, [z]: v.replace(/\D/g, '') }))} keyboardType="number-pad" />)}
          <Field label="What happened" value={note} onChangeText={setNote} multiline maxLength={2000} style={{ minHeight: 110 }} />
          <P quiet>Photos (up to 6; needed for a print problem, damage or a wrong item): {photos.length} added</P>
          {pic ? <Note kind="bad">{pic}</Note> : null}
          <Button kind="quiet" title="Take a photo" onPress={() => add(false)} />
          <Button kind="quiet" title="Choose a photo" onPress={() => add(true)} />
          {photos.length > 0 ? <Button kind="quiet" title="Remove the last photo" onPress={() => setPhotos((p) => p.slice(0, -1))} /> : null}
          <Msg m={act.msg} />
          <Button title="Send report" busy={act.busy} onPress={send} />
        </Card>
      ) : null}
    </>
  );
}
