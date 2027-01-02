import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { money, statusWords } from '../api';
import type { Claim, OrderExtras, OrderFull, Proof } from '../portal-api';
import { openFile, portal } from '../portal-session';
import { MultiPhoto } from '@almash/kit/native-app/upload-parts';
import { useUploads, type Result } from '@almash/kit/uploads';
import { randomUUID } from 'expo-crypto';
import { sendClaim, uploads, useSaved } from '../uploads';
import { DesignPictures } from '../design/Garment';
import { useGo } from '../nav';
import { CLAIM_KIND, CLAIM_STATUS, METHOD, ORDER_STEPS, PROOF_STATE } from '../portal-labels';
import { Loaded, longDay, Msg, Pick, Pull, useAct, useLoad } from '../portal-ui';
import { SITE } from '../session';
import { Added, Line, Off, Rest, Steps } from '../shop-ui';
import { Button, Card, Field, H1, Kicker, H2, Note, P, Pair } from '../ui';
import { space } from '../theme';

// An order as the site's order page shows it: progress, items, totals, where it ships, the invoice, the artwork proofs
// (review and approve here) and, once shipped, the problem report with photos (site: /account/orders/[id]).
export function Order({ number }: { number: string }) {
  const go = useGo();
  const fn = useCallback(async () => {
    const [o, x] = await Promise.all([portal.orderFull(number), portal.orderExtras(number)]);
    return o.ok ? (x.ok ? { ok: true as const, data: { o: o.data, x: x.data }, savedAt: o.savedAt } : x) : o;
  }, [number]);
  const { data, err, load, copy } = useLoad(fn);
  const [file, setFile] = useState<string | null>(null);
  const open = async (r: ReturnType<typeof portal.invoice>, name: string) => { setFile(await openFile(r, name)); };
  const o = data?.o; const x = data?.x;
  // a proof that waits for a yes is what this person came for: it stands first
  const asked = x?.proofs.some((p) => p.status === 'sent'), proofs = x && x.proofs.length > 0 ? <Proofs number={number} proofs={x.proofs} open={open} reload={load} /> : null;
  const at = o ? ORDER_STEPS.findIndex(([k]) => k === o.status) : -1;
  return (
    <Loaded ready={!!data} err={err} load={load}>
      <Pull wide onRefresh={load}>
        <Kicker>{o ? statusWords(o.status) : ''}</Kicker>
        <H1>Order {number}</H1>
        {o && at >= 0 ? <Steps steps={ORDER_STEPS.map(([, t]) => t)} at={at} /> : null}
        {asked ? proofs : null}
        <Pair>
          <>
            {o ? <Summary o={o} /> : null}
            {copy ? <P quiet>What is paid and what is still to pay show with a signal.</P> : null}
          </>
          <>
            {file ? <Note kind="bad">{file}</Note> : null}
            {o?.token ? <Button title={o.owed_cents > 0 ? `Still to pay: ${money(o.owed_cents)}` : 'Timeline, artwork and order again'} onPress={() => go(`/order/${o.token}`)} /> : null}
            {o?.token && o.owed_cents > 0 ? <Button kind="quiet" title="Timeline and artwork" onPress={() => go(`/order/${o.token}`)} /> : null}
            {x?.invoice ? <Button kind="quiet" title="Download your invoice (PDF)" onPress={() => open(portal.invoice(number), `invoice-${number}.pdf`)} /> : null}
            {asked ? null : proofs}
            {o && x?.shipped ? <Problems id={o.id} number={number} x={x} reload={load} /> : null}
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
            <P quiet>{[i.color, METHOD[i.print_method] ?? i.print_method, ...i.locations.map((l) => l.replace('_', ' '))].filter(Boolean).join(', ')}{'\n'}{Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(', ')}</P>
          </View>
        ))}
        <Added o={o} />
      </Card>
      <Card>
        <Line label="Subtotal" value={money(o.subtotal_cents)} />
        <Off o={o} />
        <Line label="Shipping" value={o.shipping_cents === 0 ? 'Free' : money(o.shipping_cents)} />
        <Line label="Tax" value={money(o.tax_cents)} />
        <Line strong label="Total (CAD)" value={money(o.total_cents)} />
        <Rest o={o} />
      </Card>
      <Card>
        <H2>Ships to</H2>
        <P>{o.customer_name}{'\n'}{a.line1}{a.line2 ? `, ${a.line2}` : ''}{'\n'}{a.city}, {a.province} {a.postal_code}</P>
        <H2>Delivery</H2>
        <P>{o.status === 'delivered' ? 'Delivered.' : o.status === 'cancelled' || o.status === 'refunded' ? 'Nothing is on its way.' : o.status === 'new' ? 'The dates are set once the order is paid.' : o.expected_to ? `Expected ${longDay(o.expected_from)} to ${longDay(o.expected_to)}` : 'We will email you the delivery date.'}{o.tracking ? `\nTracking: ${o.tracking}` : ''}</P>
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

function Problems({ id, number, x, reload }: { id: string; number: string; x: OrderExtras; reload: () => void }) {
  const act = useAct();
  const [kind, setKind] = useState(''); const [note, setNote] = useState(''); const [sizes, setSizes] = useState<Record<string, string>>({});
  const group = `claim:${id}`;
  useUploads(uploads); useSaved(group, reload);
  const waiting = uploads.finishes.some((f) => f.group === group);
  async function send() {
    if (!kind) { act.setMsg({ kind: 'bad', text: 'Choose what went wrong.' }); return; }
    if (note.trim().length < 10) { act.setMsg({ kind: 'bad', text: 'Tell us what happened, in a sentence or two.' }); return; }
    const fields: Record<string, string> = { kind, note };
    for (const [z, v] of Object.entries(sizes)) if (v.trim()) fields[`size_${z}`] = v.trim();
    const save = { number, fields };
    if (uploads.unsent(group)) {
      act.setMsg(uploads.finishWhenSent({ group, kind: 'claim', args: save, label: `Report for order ${number}`, href: `/account/orders/${number}` }) ? null : { kind: 'bad', text: uploads.words.signIn });
      return;
    }
    const r = await act.run(() => sendClaim(save, uploads.results(group), randomUUID())
      .then((data: Result) => ({ ok: true as const, data }), (e: Error) => ({ ok: false as const, code: 'refused' as const, error: e.message.includes(' ') ? e.message : 'That did not go through. Check your connection and try again.' })));
    if (r.ok) { uploads.clear(group); setKind(''); setNote(''); setSizes({}); reload(); }
  }
  return (
    <>
      <H2>Something not right?</H2>
      {x.claims.map((c: Claim) => (
        <Card key={c.number}>
          <P>Report {c.number}: {CLAIM_KIND[c.kind] ?? c.kind}{c.pieces > 0 ? `, ${c.pieces} ${c.pieces === 1 ? 'piece' : 'pieces'}` : ''}. {CLAIM_STATUS[c.status] ?? c.status}.</P>
          {c.resolution ? <P>{c.resolution}</P> : null}
          {c.tracking ? <P quiet>Reprint tracking: {c.tracking}</P> : null}
          <P quiet>Sent {longDay(c.created_at)}</P>
        </Card>
      ))}
      {waiting ? <Note kind="ok">Your report goes to us when its photos arrive. You can carry on or leave this page.</Note> : null}
      {x.can_report && !waiting ? (
        <Card>
          <P>If a print is off, something arrived damaged or pieces are missing, tell us here with a photo. We reply within one business day, and a print problem on our side is reprinted at no cost to you.</P>
          <Pick label="What went wrong" value={kind} options={Object.entries(CLAIM_KIND)} onChange={setKind} />
          <P quiet>Pieces affected, by size (leave empty if it is the whole order)</P>
          {x.sizes.map((z) => <Field key={z} label={z} value={sizes[z] ?? ''} onChangeText={(v) => setSizes((s) => ({ ...s, [z]: v.replace(/\D/g, '') }))} keyboardType="number-pad" />)}
          <Field label="What happened" value={note} onChangeText={setNote} multiline maxLength={2000} style={{ minHeight: 110 }} />
          <MultiPhoto box={uploads} group={group} sender="claim" args={{ number }} label="Photos" hint="Up to 6. Needed for a print problem, damage or a wrong item. Choose several at once." max={6} maxMb={15} />
          <Msg m={act.msg} />
          <Button title="Send report" busy={act.busy} onPress={send} />
        </Card>
      ) : null}
    </>
  );
}
