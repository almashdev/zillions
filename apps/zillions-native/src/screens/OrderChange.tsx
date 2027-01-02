import { withPostal } from '../postal';
import { useState } from 'react';
import type { OrderChangeInfo, OrderView } from '../shop-api';
import { longDay } from '../dates';
import { shop } from '../shop-session';
import { Choices, useSend } from '../shop-ui';
import { Button, Card, Field, H2, P, Said, success } from '../ui';

// A change to a confirmed order (the site's src/features/orders/OrderChange.tsx): answer the one we asked, take back your own, or ask for
// other sizes, another address or day. The price is worked out on the server and shown before anything is sent.
export function OrderChange({ t, info, address, reload }: { t: string; info: OrderChangeInfo; address: OrderView['shipping_address']; reload: () => void }) {
  const { view, lines } = info, o = view.open;
  const [f, setF] = useState<Record<string, string>>(() => ({ ...Object.fromEntries(lines.flatMap((l, i) => (l.offered.length ? l.offered.map((s) => [`s_${i}_${s}`, String(l.sizes[s] ?? '')]) : [[`q_${i}`, String(l.quantity)]]))),
    line1: address.line1, line2: address.line2 ?? '', city: address.city, province: address.province, postal_code: address.postal_code, needed_by: '', note: '' }));
  const [open, setOpen] = useState(false), [why, setWhy] = useState(false), [reason, setReason] = useState(''), [price, setPrice] = useState<{ said: string[]; text: string } | null>(null);
  const send = useSend(f);
  const set = (k: string) => (v: string) => { setF((x) => ({ ...x, [k]: v })); if (k !== 'note') setPrice(null); };
  const go = (step: string, extra: Record<string, string> = {}) => send.run(() => shop.orderDo(t, 'change', { step, ...(step === 'price' || step === 'ask' ? f : {}), ...extra }), (d) => {
    if (step === 'price') { setPrice({ said: d.said, text: d.message }); return; }
    success(); reload();   // the card starts again with what the server says now
  });
  if (!o && view.stop && !info.last) return null;
  return (
    <Card>
      <H2>{o ? (o.asked_by === 'staff' ? 'We suggest a change' : 'Your change waits for our answer') : 'Change this order'}</H2>
      {o ? <>
        {o.lines.map((l) => <P key={l}>{l}</P>)}
        {o.note ? <P quiet>{o.note}</P> : null}
        {info.price ? <P bold>{info.price}</P> : null}
        <P quiet>{o.asked_by === 'staff' ? `Accept or decline it by ${longDay(o.until)}. Until then your order stays as it is.` : 'We answer by email. Your order stays as it is until then.'}</P>
        {o.asked_by === 'staff' ? <>
          <Button kind="accent" title="Accept the change" busy={send.busy} onPress={() => go('accept', { change: o.id })} />
          {why ? <Field label="Tell us why (optional)" value={reason} onChangeText={setReason} maxLength={500} /> : null}
          <Button kind="quiet" title={why ? 'Decline the change' : 'Decline'} disabled={send.busy} onPress={() => (why ? void go('decline', { change: o.id, reason }) : setWhy(true))} />
        </> : <Button kind="quiet" title="Take it back" busy={send.busy} onPress={() => go('withdraw', { change: o.id })} />}
      </> : <>
        {info.last ? <P quiet>{info.last}</P> : null}
        {view.stop ? <P>{view.stop}</P> : !open ? <Button kind="quiet" title="Other sizes, another address or day" onPress={() => setOpen(true)} /> : <>
          {view.pieces_stop ? <P quiet>{view.pieces_stop}</P> : lines.flatMap((l, i) => (l.offered.length ? l.offered.map((s) => ({ k: `s_${i}_${s}`, label: `${l.name}, ${s}` })) : [{ k: `q_${i}`, label: `${l.name}, pieces` }])).map(({ k, label }) => <Field key={k} label={label} value={f[k]} onChangeText={set(k)} keyboardType="number-pad" maxLength={5} />)}
          <Field label="Street address" value={f.line1} onChangeText={set('line1')} autoComplete="address-line1" maxLength={200} />
          <Field label="Unit or suite (optional)" value={f.line2} onChangeText={set('line2')} autoComplete="address-line2" maxLength={200} />
          <Field label="Postal code" value={f.postal_code} onChangeText={(v) => { setF((x) => ({ ...x, ...withPostal({ postal_code: x.postal_code!, province: x.province!, city: x.city! }, v) })); setPrice(null); }} autoCapitalize="characters" autoComplete="postal-code" maxLength={10} />
          <Field label="City" value={f.city} onChangeText={set('city')} maxLength={100} />
          <Choices label="Province" options={info.provinces.map((p) => ({ value: p.code, label: p.name }))} value={f.province!} onChange={set('province')} />
          <Field label="I need it by (YYYY-MM-DD, empty keeps the day)" value={f.needed_by} onChangeText={set('needed_by')} keyboardType="numbers-and-punctuation" maxLength={10} />
          <Field label="Anything we should know (optional)" value={f.note} onChangeText={set('note')} multiline maxLength={1000} />
          {price ? <>{price.said.map((s) => <P key={s}>{s}</P>)}<P bold>{price.text}</P><P quiet>We look at it and answer by email. Nothing is charged now.</P></> : null}
          <Button kind="accent" title={price ? 'Ask for this change' : 'See the new price'} busy={send.busy} onPress={() => go(price ? 'ask' : 'price')} />
        </>}
      </>}
      {send.msg ? <Said ok={false}>{send.msg.text}</Said> : null}
    </Card>
  );
}
