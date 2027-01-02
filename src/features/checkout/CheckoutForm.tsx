"use client";

import { withPostal } from "@/lib/postal";
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { CaptureForm, captureSent } from "@almash/kit/leads/capture";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCartItems, useCartReady } from "@/lib/cart/cartStore";
import { EMPTY, filled, keepDraft, openDraft, type Known } from "@/lib/cart/checkout-draft";
import { ORDERED_KEY } from "@/lib/cart/ordered";
import { sizeText } from "@/lib/sizes";
import { useGifts, usePromo } from "@/features/providers/TenantProvider";
import { promoWords } from "@/lib/promo";
import { Problems, type LeadResult } from "@/features/forms/lead";
import { botToken } from "@/features/forms/bot-check";

interface Totals { subtotal_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; tax_rate_bps: number; total_cents: number }
interface Reward { discount?: { pct: number; tier: string; name: string }; note?: string }
const cad = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
const field = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base focus:outline-none focus:border-brand-black";
const DRAFT_KEY = "zillions-checkout";

/** Contact and shipping details, then the way to pay (the card page, or the e-Transfer steps while cards are off). Every price here comes from the server: the cart is
 *  priced again by the pricing engine, shipping and tax are added for the chosen province. What is typed is kept in the
 *  browser, so a refusal or a reload loses nothing. */
export function CheckoutForm({ provinces, eTransfer, known = null }: { known?: Known | null; provinces: Array<{ code: string; name: string }>; eTransfer: boolean }) {
  const items = useCartItems(), cartReady = useCartReady(), promo = usePromo(), gifts = useGifts();
  const [f, setF] = useState(() => filled(known));
  const [totals, setTotals] = useState<Totals | null>(null);
  const [promoNote, setPromoNote] = useState<{ ok: boolean; words: string } | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try { setF(openDraft(sessionStorage.getItem(DRAFT_KEY), known)); } catch { /* storage is off */ }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, []);
  useEffect(() => { if (ready) try { sessionStorage.setItem(DRAFT_KEY, keepDraft(f, known)); } catch { /* storage is full or off */ } }, [f, ready, known]);

  // a rewards or friend code, and the discount of a member, is checked with the email of the account
  const codeEmail = known || f.promoCode.trim() ? f.email.trim() : "";
  useEffect(() => {
    if (!ready || items.length === 0) return;
    const t = setTimeout(() => {
      fetch("/api/checkout/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, province: f.province, promoCode: f.promoCode, email: codeEmail }) })
        .then((r) => r.json())
        .then((d: { ok: boolean; totals?: Totals; reward?: Reward | null; promo?: { ok: boolean; message?: string } | null; message?: string }) => {
          if (d.ok && d.totals) { setTotals(d.totals); setReward(d.reward ?? null); setPromoNote(d.promo ? { ok: d.promo.ok, words: d.promo.message ?? (d.promo.ok ? "Code applied." : "This code cannot be used.") } : null); }
          else setResult({ ok: false, message: d.message });
        })
        .catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [items, f.province, f.promoCode, codeEmail, ready]);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setResult(null);
    try {
      const res = await fetch("/api/checkout", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items, turnstile: await botToken("checkout"), name: f.name, email: f.email, phone: f.phone, notes: f.notes, promoCode: f.promoCode,
          address: { line1: f.line1, line2: f.line2, city: f.city, province: f.province, postal_code: f.postal_code } }) });
      const d = (await res.json()) as LeadResult & { payUrl?: string; token?: string };
      if (res.ok && d.payUrl) {
        try { localStorage.setItem(ORDERED_KEY, JSON.stringify({ token: d.token, ids: items.map((i) => i.id) })); } catch { /* storage is full or off */ }
        captureSent("checkout");
        window.location.assign(d.payUrl); return; }
      setResult({ ...d, ok: false, message: d.message ?? "We could not place your order. Try again in a minute." });
    } catch {
      setResult({ ok: false, message: "You seem to be offline. Check your connection and try again." });
    }
    setBusy(false);
  }

  if (!cartReady) return <p className="font-body py-16 text-center" role="status">Opening your cart</p>;
  if (ready && items.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="font-subheading text-xl uppercase tracking-wide text-brand-black/60 mb-6">Your cart is empty</p>
        <Link data-bm="primary" href="/catalog" className="inline-block px-8 py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Browse the catalogue</Link>
      </div>
    );
  }

  return (
    <form noValidate onSubmit={pay} translate="no" className="grid grid-cols-1 lg:grid-cols-3 gap-10">
      <CaptureForm form="checkout" />
      <div className="lg:col-span-2 flex flex-col gap-4">
        <h2 className="text-2xl">Contact</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block"><span className="block label-red mb-1.5">Full name</span><input className={field} name="name" autoComplete="name" value={f.name} onChange={set("name")} /></label>
          <label className="block"><span className="block label-red mb-1.5">Email</span><input id="rl-checkoutform" className={field} name="email" type="email" autoComplete="email" value={f.email} onChange={set("email")} /></label><AppleRelayNote inputId="rl-checkoutform" className="font-body text-xs text-brand-grey-dark" />
        </div>
        <label className="block"><span className="block label-red mb-1.5">Phone (optional, the carrier asks for one)</span><input className={field} name="phone" type="tel" autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
        <h2 className="text-2xl mt-4">Ship to</h2>
        <label className="block"><span className="block label-red mb-1.5">Street address</span><input className={field} name="line1" autoComplete="address-line1" value={f.line1} onChange={set("line1")} /></label>
        <label className="block"><span className="block label-red mb-1.5">Unit or suite (optional)</span><input className={field} name="line2" autoComplete="address-line2" value={f.line2} onChange={set("line2")} /></label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block"><span className="block label-red mb-1.5">Postal code</span><input className={field} name="postal_code" autoComplete="postal-code" value={f.postal_code} onChange={(e) => setF(withPostal(f, e.target.value))} /></label>
          <label className="block"><span className="block label-red mb-1.5">City</span><input className={field} name="city" autoComplete="address-level2" value={f.city} onChange={set("city")} /></label>
          <label className="block"><span className="block label-red mb-1.5">Province</span>
            <select className={field} name="province" autoComplete="address-level1" value={f.province} onChange={set("province")}>{provinces.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
        </div>
        <label className="block"><span className="block label-red mb-1.5">Order notes (optional)</span><textarea className={`${field} h-24 py-2`} name="notes" value={f.notes} onChange={set("notes")} maxLength={2000} /></label>
      </div>

      <aside className="bg-brand-grey p-6 h-fit flex flex-col gap-3">
        <h2 className="text-2xl">Order summary</h2>
        <ul className="font-body text-sm divide-y divide-brand-grey-dark">
          {items.map((it) => <li key={it.id} className="py-2 flex justify-between gap-3"><span className="min-w-0"><span className="block">{it.quantity} x {it.productName}</span><span className="block text-brand-black/70">{[it.color, sizeText(it.sizeBreakdown)].filter(Boolean).join(", ")}</span></span></li>)}
        </ul>
        <label className="block"><span className="block label-red mb-1.5">Discount code</span><input className={field} name="promo" value={f.promoCode} onChange={set("promoCode")} maxLength={20} autoCapitalize="characters" /></label>
        {gifts && <p className="font-body text-sm text-brand-black/70" data-testid="gift-later">You have a gift card? You use it on the next page, once the order is placed.</p>}
        {promo && !f.promoCode.trim() && <p className="font-body text-sm" data-testid="promo">{promoWords(promo)}<br /><button type="button" data-bm="sm" className="underline min-h-11" onClick={() => setF({ ...f, promoCode: promo.code })}>Use {promo.code}</button></p>}
        {promoNote && <p className="font-body text-sm" role="status">{promoNote.words}{!promoNote.ok && <><br /><button type="button" data-bm="sm" className="underline min-h-11" onClick={() => setF({ ...f, promoCode: "" })}>Go on without a code</button></>}</p>}
        {reward?.note && <p className="font-body text-sm text-brand-black/70">{reward.note}{!known && <> <Link href="/account/login?next=/checkout" className="underline">Sign in</Link></>}</p>}
        <dl className="font-body text-sm flex flex-col gap-1.5 border-t border-brand-grey-dark pt-3" aria-live="polite">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{totals ? cad(totals.subtotal_cents) : "..."}</dd></div>
          {totals && totals.discount_cents > 0 && <div className="flex justify-between gap-3"><dt>{reward?.discount ? `${reward.discount.tier} discount (${reward.discount.pct}%, ${reward.discount.name})` : "Discount"}</dt><dd>-{cad(totals.discount_cents)}</dd></div>}
          <div className="flex justify-between"><dt>Shipping</dt><dd>{totals ? (totals.shipping_cents === 0 ? "Free" : cad(totals.shipping_cents)) : "..."}</dd></div>
          <div className="flex justify-between"><dt>Tax{totals ? ` (${totals.tax_rate_bps / 100}%)` : ""}</dt><dd>{totals ? cad(totals.tax_cents) : "..."}</dd></div>
          <div className="flex justify-between font-semibold text-base border-t border-brand-grey-dark pt-2"><dt>Total (CAD)</dt><dd>{totals ? cad(totals.total_cents) : "..."}</dd></div>
        </dl>
        <Problems result={result} />
        <button data-bm="primary" type="submit" disabled={busy || !totals} title={busy ? 'One moment: this is still working.' : !totals ? 'One moment: the totals are loading.' : undefined} className="h-12 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">
          {busy ? (eTransfer ? "Placing your order" : "Opening the payment page") : eTransfer ? "Place my order" : "Continue to payment"}
        </button>
        <p className="font-body text-sm text-brand-black/70">{eTransfer ? "You pay by Interac e-Transfer. The next page shows how, and we email you the steps." : "You pay in a secure form run by our payment provider. We never see your card number."}</p>
      </aside>
    </form>
  );
}
