import { withPostal } from '../postal';
import { useEffect, useRef, useState } from 'react';
import { toLines } from '../cart';
import { onAuth } from '../auth-state';
import { cad, cart, shop, useCartItems, useLoad } from '../shop-session';
import type { Buyer, Offer, Reward, Totals } from '../shop-api';
import { useGo, useSignedIn } from '../nav';
import { portal } from '../portal-session';
import { Choices, Line, useSend } from '../shop-ui';
import { useUnsent } from '../unsent';
import { Button, Card, Empty, Field, H1, Kicker, H2, Note, P, Screen, Skeleton, Pair, Said } from '../ui';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

const EMPTY: Buyer = { name: '', email: '', phone: '', notes: '', promoCode: '', address: { line1: '', line2: '', city: '', province: 'ON', postal_code: '' } };
let draft: Buyer = EMPTY;   // what was typed is kept while the app is open, so a refusal or a trip back loses nothing
onAuth((signedIn) => { if (!signedIn) draft = EMPTY; });   // never shown to the next person on this phone

// The site's /checkout: contact and shipping details, a discount code, the totals from the server (the lines are priced
// again, shipping and tax added for the province), then on to payment on the order page, in the provider's own card sheet.
export function Checkout() {
  const go = useGo(); const items = useCartItems();
  const [b, setB] = useState<Buyer>(draft);
  const [totals, setTotals] = useState<Totals | null>(null); const [reward, setReward] = useState<Reward | null>(null); const [promo, setPromo] = useState<{ ok: boolean; words: string } | null>(null); const [note, setNote] = useState<string | null>(null); const [offer, setOffer] = useState<Offer | null>(null);
  const info = useLoad(() => shop.checkoutInfo(), []);
  const unsent = useUnsent('checkout', '/checkout', b);
  const send = useSend(b); const off = info.data?.provider === 'off';
  useEffect(() => { draft = b; }, [b]);
  const signedIn = useSignedIn();
  const was = useRef(signedIn);
  useEffect(() => {   // a signed-in customer finds the form filled in: the profile, and where the last paid order went. What was typed stays.
    if (was.current && !signedIn) setB(EMPTY);
    was.current = signedIn;
    if (!signedIn) return;
    let live = true;
    void portal.profile().then((r) => {
      if (!live || !r.ok) return;
      const p = r.data, a = p.address;
      setB((x) => ({ ...x, name: x.name || (p.name ?? ''), email: x.email || p.email, phone: x.phone || (p.phone ?? ''),
        address: a?.line1 && !(x.address.line1 || x.address.city || x.address.postal_code) ? { line1: a.line1, line2: a.line2 ?? '', city: a.city ?? '', province: a.province ?? 'ON', postal_code: a.postal_code ?? '' } : x.address }));
    });
    return () => { live = false; };
  }, [signedIn]);
  const codeEmail = signedIn || b.promoCode.trim() ? b.email.trim() : ''; // a rewards or friend code, and the discount of a member, is checked with the email of the account
  const lines = JSON.stringify(toLines(items));
  useEffect(() => {
    if (items.length === 0) return;
    let live = true;
    const t = setTimeout(async () => {
      const r = await shop.totals(toLines(items), b.address.province, b.promoCode, codeEmail);
      if (!live) return;
      if (r.ok) { setTotals(r.data.totals); setReward(r.data.reward ?? null); setOffer(r.data.offer ?? null); setPromo(r.data.promo ? { ok: r.data.promo.ok, words: r.data.promo.message ?? (r.data.promo.ok ? 'Code applied.' : 'This code cannot be used.') } : null); setNote(null); } else setNote(r.error);
    }, 300);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, b.address.province, b.promoCode, codeEmail, signedIn]);
  const set = (k: 'name' | 'email' | 'phone' | 'notes' | 'promoCode') => (v: string) => setB((x) => ({ ...x, [k]: v }));
  const addr = (k: keyof Buyer['address']) => (v: string) => setB((x) => ({ ...x, address: { ...x.address, [k]: v } }));

  if (items.length === 0) return <Screen><Empty title="Your cart is empty" /><Button kind="accent" title="Browse the catalogue" onPress={() => go('/catalog')} /></Screen>;
  return (
    <Screen wide>
      <Kicker>Secure checkout</Kicker>
      <H1>Checkout</H1>
      <Pair>
        <>
          <Card>
            <H2>Contact</H2>
            <Field label="Full name" value={b.name} onChangeText={set('name')} onBlur={unsent.left} autoComplete="name" textContentType="name" />
            <Field label="Email" value={b.email} onChangeText={set('email')} onBlur={unsent.left} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
            {isAppleRelay(b.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
            <Field label="Phone (optional, the carrier asks for one)" value={b.phone} onChangeText={set('phone')} onBlur={unsent.left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          </Card>
          <Card>
            <H2>Ship to</H2>
            <Field label="Street address" value={b.address.line1} onChangeText={addr('line1')} autoComplete="street-address" textContentType="streetAddressLine1" />
            <Field label="Unit or suite (optional)" value={b.address.line2} onChangeText={addr('line2')} textContentType="streetAddressLine2" />
            <Field label="Postal code" value={b.address.postal_code} onChangeText={(v) => setB((x) => ({ ...x, address: withPostal(x.address, v) }))} autoCapitalize="characters" autoComplete="postal-code" textContentType="postalCode" maxLength={10} />
            <Field label="City" value={b.address.city} onChangeText={addr('city')} textContentType="addressCity" />
            {info.data ? <Choices label="Province" options={info.data.provinces.map((p) => ({ value: p.code, label: p.name }))} value={b.address.province} onChange={(v) => setB((x) => ({ ...x, address: { ...x.address, province: v } }))} /> : info.busy ? <Skeleton rows={2} /> : <Note kind="bad">{info.err?.text}</Note>}
            <Field label="Order notes (optional)" value={b.notes} onChangeText={set('notes')} multiline maxLength={2000} style={{ minHeight: 96, textAlignVertical: 'top' }} />
          </Card>
        </>
        <>
          <Card>
            <H2>Order summary</H2>
            {items.map((i) => <P key={i.id}>{i.quantity} x {i.productName}</P>)}
            <Field label="Discount code" value={b.promoCode} onChangeText={set('promoCode')} maxLength={20} autoCapitalize="characters" />
            {info.data?.gifts ? <P quiet>You have a gift card? You use it on the next page, once the order is placed.</P> : null}
            {promo ? <><P quiet>{promo.words}</P>{promo.ok ? null : <Button kind="quiet" title="Go on without a code" onPress={() => set('promoCode')('')} />}</> : null}
            {offer && !b.promoCode.trim() ? <><P>{offer.words}</P><Button kind="quiet" title={`Use ${offer.code}`} onPress={() => set('promoCode')(offer.code)} /></> : null}
            {reward?.note ? <><P quiet>{reward.note}</P>{signedIn ? null : <Button kind="quiet" title="Sign in" onPress={() => go('/account/login')} />}</> : null}
            {totals ? (
              <>
                <Line label="Subtotal" value={cad(totals.subtotal_cents)} />
                {totals.discount_cents > 0 ? <Line label={reward?.discount ? `${reward.discount.tier} discount (${reward.discount.pct}%, ${reward.discount.name})` : 'Discount'} value={`-${cad(totals.discount_cents)}`} /> : null}
                <Line label="Shipping" value={totals.shipping_cents === 0 ? 'Free' : cad(totals.shipping_cents)} />
                <Line label={`Tax (${totals.tax_rate_bps / 100}%)`} value={cad(totals.tax_cents)} />
                <Line strong label="Total (CAD)" value={cad(totals.total_cents)} />
              </>
            ) : note ? null : <Skeleton rows={4} />}
            {note ? <Note kind="bad">{note}</Note> : null}
            {send.msg ? <Said ok={send.msg.kind === 'ok'}>{send.msg.text}</Said> : null}
            <Button kind="accent" title={off ? 'Place my order' : 'Continue to payment'} busy={send.busy} disabled={!totals}
              onPress={() => send.run(() => shop.checkout(toLines(items), b), (d) => { unsent.sent(); cart.placed(d.token); go(`/order/${d.token}`); })} />
            <P quiet>{off ? 'You pay by Interac e-Transfer. The next page shows how, and we email you the steps.' : "You pay in our payment provider's secure card form. We never see your card number."}</P>
          </Card>
        </>
      </Pair>
    </Screen>
  );
}
