import { useEffect, useState } from 'react';
import type { EstimateItem, PrintMethod, SpeedTier } from '../shop-api';
import { cad, shop, useLoad } from '../shop-session';
import { METHOD } from '../portal-labels';
import { Choices, Done, Toggles, useSend } from '../shop-ui';
import { useUnsent } from '../unsent';
import { Button, Card, Field, H1, H2, Kicker, Note, P, Screen, Skeleton, Pair, Said } from '../ui';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { FormVoice } from '@almash/kit/native-app/voice-slot';

const VOICE = [{ id: 'name', label: 'Name', kind: 'text' }, { id: 'email', label: 'Email', kind: 'email' }, { id: 'phone', label: 'Phone', kind: 'text' }, { id: 'notes', label: 'General notes', kind: 'long' }] as const;
interface Item { id: string; productType: string; productStyle: string; quantity: number; method: PrintMethod; locations: string[]; colorCount: number; stitchCount: number; threadColors: number; speedTier: SpeedTier; notes: string }
let seq = 0;
const makeItem = (): Item => ({ id: `i${++seq}`, productType: 't-shirt', productStyle: '', quantity: 50, method: 'screen_print', locations: ['front'], colorCount: 1, stitchCount: 8000, threadColors: 2, speedTier: 'economy', notes: '' });
const METHODS: PrintMethod[] = ['screen_print', 'embroidery', 'dtf', 'dtg'];
const SPEEDS: Array<{ value: SpeedTier; label: string }> = [{ value: 'economy', label: 'Economy (-5%)' }, { value: 'standard', label: 'Standard' }, { value: 'rush', label: 'Rush (+20%)' }];

// The site's /quote: contact info, one or more products with method, locations and speed, a live estimate range, notes,
// then Submit Quote Request. A bundle from /bundles pre-fills the items (?bundle=), and a link from a price, brand or
// service page the product, method and quantity it was about (the site reads both).
export function Quote({ q_bundle, q_product, q_method, q_qty, q_colours, q_style }: Record<`q_${'bundle' | 'product' | 'method' | 'qty' | 'colours' | 'style'}`, string | undefined>) {
  const from = JSON.stringify({ bundle: q_bundle, product: q_product, method: q_method, qty: q_qty, colours: q_colours, style: q_style });   // what the link was about
  const form = useLoad(() => shop.quoteForm(JSON.parse(from) as Record<string, string>), [from]);
  const [items, setItems] = useState<Item[]>([makeItem()]); const [filled, setFilled] = useState(false);
  const [contact, setContact] = useState({ name: '', email: '', phone: '', notes: '' });
  const [est, setEst] = useState<Array<{ low_cents: number; high_cents: number } | null>>([]);
  const [sent, setSent] = useState(false); const send = useSend(contact); const unsent = useUnsent('quote', '/quote', contact);
  useEffect(() => { const p = form.data?.prefill; if (p && !filled) { setItems(p.map((x) => ({ ...makeItem(), ...x, productStyle: x.productStyle, colorCount: x.colorCount ?? 1, stitchCount: x.stitchCount ?? 8000, threadColors: x.threadColors ?? 2 }))); setFilled(true); } else if (form.data?.first && !filled) { setItems([{ ...makeItem(), ...form.data.first }]); setFilled(true); } }, [form.data, filled]);
  const key = JSON.stringify(items.map((i) => [i.productType, i.quantity, i.method, i.locations, i.colorCount, i.stitchCount, i.threadColors, i.speedTier]));
  useEffect(() => {
    const t = setTimeout(async () => {
      const r = await shop.estimate(items.map((i): EstimateItem => ({ productType: i.productType, quantity: i.quantity, method: i.method, locations: i.locations, colorCount: i.colorCount, stitchCount: i.stitchCount, threadColors: i.threadColors, speedTier: i.speedTier })));
      if (r.ok) setEst(r.data.rows);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const upd = (id: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const low = est.reduce((a, e) => a + (e?.low_cents ?? 0), 0), high = est.reduce((a, e) => a + (e?.high_cents ?? 0), 0);

  const bundle = form.data?.prefill ? q_bundle : undefined;

  async function submit() {
    if (items.some((i) => i.locations.length === 0)) { send.setMsg({ kind: 'bad', text: 'Each item needs at least one print location.' }); return; }
    const summaries = items.map((it, n) => {
      const m = METHOD[it.method] ?? it.method;
      const detail = it.method === 'screen_print' ? `${m}, ${it.colorCount} ink ${it.colorCount === 1 ? 'colour' : 'colours'}` : it.method === 'embroidery' ? `${m}, ${(it.stitchCount / 1000).toFixed(0)}k stitches, ${it.threadColors} thread ${it.threadColors === 1 ? 'colour' : 'colours'}` : m;
      const desc = it.productStyle ? `${it.productType} (${it.productStyle})` : it.productType;
      return `Item ${n + 1}: ${it.quantity}x ${desc} / ${detail} / locations: ${it.locations.join(', ')} / ${it.speedTier} speed${it.notes ? ` / notes: ${it.notes}` : ''}`;
    });
    await send.run(() => shop.lead({ kind: 'quote', name: contact.name, email: contact.email, phone: contact.phone, message: [...(bundle ? [`Bundle asked for: ${bundle} (its price is on /bundles)`] : []), ...summaries, contact.notes].filter(Boolean).join('\n'),
      detail: { product_type: items[0]?.productType, quantity: items[0]?.quantity, method: items[0]?.method, items: items.map((it) => ({ product_type: it.productType, quantity: it.quantity, method: it.method, color_count: it.colorCount, stitch_count: it.stitchCount, thread_colors: it.threadColors, locations: it.locations, speed_tier: it.speedTier })) } }), () => { unsent.sent(); setSent(true); });
  }
  if (sent) return <Done title="Quote Sent!" body="We'll follow up within 24 hours with a confirmed quote for all your items." />;
  return (
    <Screen wide>
      <Kicker>No Commitment</Kicker>
      <H1>Get a Quote</H1>
      <P quiet>Add as many products and decoration types as you need. Price updates live. Submit when ready. No account required.</P>
      <Pair>
        <>
          <Card>
            <H2>Your info</H2>
            <FormVoice fields={VOICE} values={contact} onFill={(got) => setContact((x) => ({ ...x, ...got }))} />
            <Field label="Name *" value={contact.name} onChangeText={(v) => setContact({ ...contact, name: v })} onBlur={unsent.left} autoComplete="name" textContentType="name" />
            <Field label="Email *" value={contact.email} onChangeText={(v) => setContact({ ...contact, email: v })} onBlur={unsent.left} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            {isAppleRelay(contact.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
            <Field label="Phone" value={contact.phone} onChangeText={(v) => setContact({ ...contact, phone: v })} onBlur={unsent.left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          </Card>
          {form.busy && !form.data ? <Skeleton rows={4} /> : form.data ? items.map((it, n) => (
            <Card key={it.id}>
              <H2>Item {n + 1}</H2>
              <Choices label="Product Type" options={form.data!.product_types} value={it.productType} onChange={(v) => upd(it.id, { productType: v })} />
              <Field label="Quantity" value={String(it.quantity)} onChangeText={(v) => upd(it.id, { quantity: Math.min(1_000_000, Math.max(0, parseInt(v.replace(/\D/g, ''), 10) || 0)) })} keyboardType="number-pad" />
              <Field label="Brand / Style (optional)" value={it.productStyle} onChangeText={(v) => upd(it.id, { productStyle: v })} placeholder="e.g. Gildan 18500 Heavy Blend Hoodie, Black" />
              <Choices label="Print Method" options={METHODS.map((m) => ({ value: m, label: METHOD[m] ?? m }))} value={it.method} onChange={(m) => upd(it.id, { method: m })} />
              <Toggles label="Print Locations" options={form.data!.locations} value={it.locations} onToggle={(l) => upd(it.id, { locations: it.locations.includes(l) ? it.locations.filter((x) => x !== l) : [...it.locations, l] })} />
              {it.method === 'screen_print' ? <Choices label={`Ink colours: ${it.colorCount}`} options={[1, 2, 3, 4, 5, 6].map((v) => ({ value: v, label: String(v) }))} value={it.colorCount} onChange={(v) => upd(it.id, { colorCount: v })} /> : null}
              {it.method === 'embroidery' ? (
                <>
                  <Choices label="Stitch Count" options={[5000, 6000, 7000, 8000, 9000, 10000].map((v) => ({ value: v, label: `${v / 1000}k` }))} value={it.stitchCount} onChange={(v) => upd(it.id, { stitchCount: v })} />
                  <Choices label={`Thread colours: ${it.threadColors}`} options={[1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ value: v, label: String(v) }))} value={it.threadColors} onChange={(v) => upd(it.id, { threadColors: v })} />
                  <P quiet>Number of thread colours in your design</P>
                </>
              ) : null}
              <Choices label="Production Speed" options={SPEEDS} value={it.speedTier} onChange={(v) => upd(it.id, { speedTier: v })} />
              <Field label="Notes for this item (optional)" value={it.notes} onChangeText={(v) => upd(it.id, { notes: v })} multiline placeholder="Colours, artwork details, special requirements..." style={{ minHeight: 72, textAlignVertical: 'top' }} />
              {est[n] ? <P quiet>Est. for this item: {cad(est[n]!.low_cents)} to {cad(est[n]!.high_cents)}</P> : null}
              {items.length > 1 ? <Button kind="quiet" title={`Remove item ${n + 1}`} onPress={() => setItems((xs) => xs.filter((x) => x.id !== it.id))} /> : null}
            </Card>
          )) : <Note kind="bad">{form.err?.text}</Note>}
          <Button kind="quiet" title="Add Another Product" onPress={() => setItems((xs) => [...xs, makeItem()])} />
        </>
        <>
          <Field label="General Notes (optional)" value={contact.notes} onChangeText={(v) => setContact({ ...contact, notes: v })} multiline placeholder="Overall artwork notes, deadline, or anything else..." style={{ minHeight: 88, textAlignVertical: 'top' }} />
          <Card>
            <Kicker>Total Estimate ({items.length} item{items.length > 1 ? 's' : ''})</Kicker>
            <H1>{low > 0 ? `${cad(low)} to ${cad(high)}` : '-'}</H1>
            <P quiet>±15% of final quote</P>
            {bundle ? <P quiet>This estimate is for the same items bought one by one. Your request names the bundle, and we quote it at the price on the bundles page.</P> : null}
            {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
            <Button kind="accent" title="Submit Quote Request" busy={send.busy} onPress={submit} />
          </Card>
        </>
      </Pair>
    </Screen>
  );
}
