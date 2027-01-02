"use client";

import { withPostal } from "@/lib/postal";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Problems, type LeadResult } from "@/features/forms/lead";
import { cad } from "@/features/orders/OrderSummary";

interface Totals { subtotal_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; total_cents: number }
const EMPTY = { name: "", phone: "", line1: "", line2: "", city: "", province: "ON", postal_code: "", reason: "" };

/** A closed quote, asked for again in one tap. */
export function AskAgain({ token, asked }: { token: string; asked: boolean }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(asked ? { ok: true, message: "You asked for this quote again. We look at it and email it to you, on this same link." } : null);
  async function ask() {
    setBusy(true);
    try {
      const r = await fetch("/api/quote/again", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const d = (await r.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      setSaid({ ok: d.ok === true, message: d.message ?? "We could not send this. Try again in a minute." });
    } catch { setSaid({ ok: false, message: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  return (
    <div className="flex flex-col gap-3">
      {said && <p className="font-body" role={said.ok ? "status" : "alert"}>{said.message}</p>}
      {!said?.ok && <div><button type="button" onClick={ask} disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{busy ? "Sending" : "Ask for this quote again"}</button></div>}
    </div>
  );
}

/** The customer's answer to a quote: approve with a shipping address and pay, or decline with a reason. Shipping and
 *  tax follow the chosen province. What is typed is kept when something is missing. */
export function QuoteAnswer({ token, version, name, provinces, eTransfer, payOnly = false }: { token: string; /** the version on screen: an older one is never approved */ version: number; name: string; eTransfer: boolean; provinces: Array<{ code: string; name: string }>; payOnly?: boolean }) {
  const [f, setF] = useState({ ...EMPTY, name });
  const [totals, setTotals] = useState<Totals | null>(null);
  const [result, setResult] = useState<LeadResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [declined, setDeclined] = useState(false);
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((v) => ({ ...v, [k]: e.target.value }));

  useEffect(() => {
    if (payOnly) return;
    let live = true;
    fetch("/api/quote/totals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, province: f.province }) })
      .then((r) => r.json()).then((d: { ok: boolean; totals?: Totals }) => { if (live) setTotals(d.ok ? d.totals ?? null : null); }).catch(() => { if (live) setTotals(null); });
    return () => { live = false; };
  }, [token, version, f.province, payOnly]);

  async function post(path: string, payload: Record<string, unknown>) {
    setBusy(true); setResult(null);
    try {
      const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, ...payload }) });
      const d = (await res.json().catch(() => ({}))) as LeadResult & { payUrl?: string };
      if (d.ok && d.payUrl) { window.location.assign(d.payUrl); return; }
      if (d.ok) { setDeclined(true); setBusy(false); return; }
      setResult({ ...d, ok: false, message: d.message ?? "We could not send this. Try again in a minute." });
    } catch { setResult({ ok: false, message: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }
  const approve = (e: React.FormEvent) => { e.preventDefault(); void post("/api/quote/approve", payOnly ? { version } : { version, name: f.name, phone: f.phone, address: { line1: f.line1, line2: f.line2, city: f.city, province: f.province, postal_code: f.postal_code } }); };
  // the price changed while this page was open: one press shows the new one, and what was typed stays
  const router = useRouter();
  const changed = result && !result.ok && /changed|no longer open/.test(result.message ?? "") ? <div><button type="button" onClick={() => { setResult(null); router.refresh(); }} className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm">Show the quote as it is now</button></div> : null;
  const decline = (e: React.FormEvent) => { e.preventDefault(); void post("/api/quote/decline", { reason: f.reason }); };

  const field = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base text-brand-black bg-white";
  const lab = "block label-red mb-1";
  const primary = "h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
  if (declined) return <p className="font-body" role="status">Thank you for telling us. The quote is closed. If you change your mind, open this link again.</p>;
  if (payOnly) return (
    <form translate="no" onSubmit={approve} className="flex flex-col gap-3">
      <p className="font-body" role="status">You approved this quote. The order is waiting for payment.</p>
      <Problems result={result} />{changed}
      <div><button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={primary}>{busy ? "Opening" : eTransfer ? "See how to pay" : "Pay now"}</button></div>
    </form>
  );
  return (
    <>
      <form translate="no" noValidate onSubmit={approve} className="flex flex-col gap-4">
        <h2 className="text-2xl">{eTransfer ? "Approve this quote" : "Approve and pay"}</h2>
        <p className="font-body text-sm">Tell us where to ship. Shipping and tax are added for your province, then {eTransfer ? "the next page shows how to pay by Interac e-Transfer" : "you pay in a secure form"}.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block"><span className={lab}>Name</span><input className={field} name="name" autoComplete="name" value={f.name} onChange={set("name")} /></label>
          <label className="block"><span className={lab}>Mobile (optional)</span><input className={field} name="phone" type="tel" autoComplete="tel" value={f.phone} onChange={set("phone")} /></label>
          <label className="block sm:col-span-2"><span className={lab}>Street address</span><input className={field} name="line1" autoComplete="address-line1" value={f.line1} onChange={set("line1")} /></label>
          <label className="block sm:col-span-2"><span className={lab}>Unit or suite (optional)</span><input className={field} name="line2" autoComplete="address-line2" value={f.line2} onChange={set("line2")} /></label>
          <label className="block"><span className={lab}>Postal code</span><input className={field} name="postal_code" autoComplete="postal-code" value={f.postal_code} onChange={(e) => setF((v) => withPostal(v, e.target.value))} /></label>
          <label className="block"><span className={lab}>City</span><input className={field} name="city" autoComplete="address-level2" value={f.city} onChange={set("city")} /></label>
          <label className="block"><span className={lab}>Province</span><select className={field} name="province" autoComplete="address-level1" value={f.province} onChange={set("province")}>{provinces.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
        </div>
        {/* a dl holds only dt and dd pairs: the hint before a province is chosen is a paragraph (axe definition-list) */}
        <div className="font-body text-sm border border-brand-grey-dark p-4 max-w-sm" aria-live="polite">
          {totals ? (<dl>
            <div className="flex justify-between py-1"><dt>Shipping</dt><dd>{totals.shipping_cents === 0 ? "Free" : cad(totals.shipping_cents)}</dd></div>
            <div className="flex justify-between py-1"><dt>Tax</dt><dd>{cad(totals.tax_cents)}</dd></div>
            <div className="flex justify-between py-1 border-t border-brand-black font-semibold"><dt>Total to pay</dt><dd>{cad(totals.total_cents)}</dd></div>
          </dl>) : <p>Choose a province to see shipping, tax and the total.</p>}
        </div>
        <Problems result={declining ? null : result} />{!declining && changed}
        <div className="flex flex-wrap gap-3 items-center">
          <button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className={primary}>{busy ? "One moment" : eTransfer ? "Approve the quote" : "Approve and pay"}</button>
          {!declining && <button type="button" onClick={() => { setDeclining(true); setResult(null); }} className="h-12 px-4 underline font-body text-sm">Decline this quote</button>}
        </div>
      </form>
      {declining && (
        <form noValidate onSubmit={decline} className="flex flex-col gap-3 mt-8 border-t border-brand-grey-dark pt-6">
          <h2 className="text-2xl">Decline this quote</h2>
          <label className="block"><span className={lab}>What would have made it work? (optional)</span><textarea className={`${field} h-24 py-2`} name="reason" maxLength={1000} value={f.reason} onChange={set("reason")} /></label>
          <Problems result={result} />
          <div className="flex flex-wrap gap-3"><button type="submit" disabled={busy} title={busy ? 'One moment: this is still working.' : undefined} className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{busy ? "Sending" : "Decline the quote"}</button>
            <button type="button" onClick={() => setDeclining(false)} className="h-12 px-4 underline font-body text-sm">Keep the quote</button></div>
        </form>
      )}
    </>
  );
}
