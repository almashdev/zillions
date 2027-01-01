"use client";

import { typedMoney } from '@/lib/typed-money';
import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { useActionState, useState } from "react";
import { saveQuote } from "@/server/quote-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

interface Line { description: string; print_method: string; quantity: string; unit: string; setup: string; /** its place in the quote the customer has ("" for a new line): its order line and size list go with it */ was: string }
const START: ActionState = { ok: true, message: "" };
const BLANK: Line = { description: "", print_method: "screen_print", quantity: "", unit: "", setup: "", was: "" };
const METHODS: Array<[string, string]> = [["screen_print", "Screen printing"], ["embroidery", "Embroidery"], ["dtf", "DTF transfer"], ["dtg", "DTG print"]];
const toCents = (v: string) => Math.round(Number(typedMoney(v)) * 100);
const money = (c: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format((Number.isFinite(c) ? c : 0) / 100);

const SAVE = { draft: "Save the draft", sent: "Save the change", closed: "Open it again", approved: "Save and change the order" } as const;

/** The staff form of a quote: lines with a description, a print method, the pieces, the price per piece and a setup
 *  fee; a discount; how long it stays open; a note the customer reads. The running total shows before saving. */
export function QuoteForm({ id, lead, initial, defaults, askWho = false, who, first, state: at = "draft" }: { id?: string; /** a quote that went out: saving sends its next version */ state?: keyof typeof SAVE; lead?: string; askWho?: boolean; who?: { name: string; email: string; phone: string };
  /** what the lead asked for, as the first line: the price is left to the person */ first?: { description: string; print_method: string; quantity: string } | null; defaults: { valid_days: number };
  initial?: { lines: Array<{ description: string; print_method: string; quantity: number; unit_cents: number; setup_cents: number }>; discount_cents: number; valid_days: number; note: string | null; speed_tier: string } }) {
  const [state, run, pending] = useActionState(saveQuote, START);
  const [lines, setLines] = useState<Line[]>(initial?.lines.length ? initial.lines.map((l, i) => ({ was: String(i), description: l.description, print_method: l.print_method, quantity: String(l.quantity), unit: (l.unit_cents / 100).toFixed(2), setup: l.setup_cents ? (l.setup_cents / 100).toFixed(2) : "" })) : [{ ...BLANK, ...first }]);
  const [discount, setDiscount] = useState(initial?.discount_cents ? (initial.discount_cents / 100).toFixed(2) : "");
  const edit = (i: number, k: keyof Line, v: string) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const payload = lines.map((l) => ({ description: l.description, print_method: l.print_method, quantity: l.quantity.trim(), unit_cents: String(toCents(l.unit || "0") || 0), setup_cents: String(toCents(l.setup || "0") || 0), was: l.was }));
  const subtotal = lines.reduce((n, l) => n + (toCents(l.unit || "0") || 0) * (Number(l.quantity) || 0) + (toCents(l.setup || "0") || 0), 0);
  const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";
  return (
    <form action={run} className="flex flex-col gap-5">
      {id && <input type="hidden" name="id" value={id} />}
      {lead && <input type="hidden" name="lead" value={lead} />}
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />
      {askWho && (
        <fieldset className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
          <legend className="font-subheading text-xs uppercase tracking-widest mb-2">Who the quote is for</legend>
          <label className="font-body text-sm">Name<input className={input} name="customer_name" defaultValue={who?.name} autoComplete="off" maxLength={120} /></label>
          <label className="font-body text-sm">Email<input id="rl-quoteform" className={input} name="customer_email" defaultValue={who?.email} type="email" autoComplete="off" maxLength={200} /></label><AppleRelayNote inputId="rl-quoteform" className="font-body text-xs text-brand-grey-dark" />
          <label className="font-body text-sm">Mobile (optional)<input className={input} name="customer_phone" defaultValue={who?.phone} type="tel" autoComplete="off" maxLength={40} /></label>
        </fieldset>
      )}
      <ol className="flex flex-col gap-4">
        {lines.map((l, i) => (
          <li key={i} className="bg-white border border-brand-grey-dark p-4">
            <fieldset className="grid grid-cols-2 lg:grid-cols-12 gap-3">
              <legend className="font-subheading text-xs uppercase tracking-widest mb-2">Line {i + 1}</legend>
              <label className="col-span-2 lg:col-span-5 font-body text-sm">Item<input className={input} value={l.description} onChange={(e) => edit(i, "description", e.target.value)} maxLength={200} placeholder="Heavy hoodie, left chest logo" /></label>
              <label className="col-span-2 lg:col-span-2 font-body text-sm">Print method<select className={input} value={l.print_method} onChange={(e) => edit(i, "print_method", e.target.value)}>{METHODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
              <label className="lg:col-span-1 font-body text-sm">Pieces<input className={input} inputMode="numeric" value={l.quantity} onChange={(e) => edit(i, "quantity", e.target.value)} /></label>
              <label className="lg:col-span-2 font-body text-sm">Price each ($)<input className={input} inputMode="decimal" value={l.unit} onChange={(e) => edit(i, "unit", e.target.value)} /></label>
              <label className="lg:col-span-2 font-body text-sm">Setup fee ($)<input className={input} inputMode="decimal" value={l.setup} onChange={(e) => edit(i, "setup", e.target.value)} /></label>
              {lines.length > 1 && <button type="button" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="col-span-2 lg:col-span-12 justify-self-start underline font-body text-sm h-11">Remove line {i + 1}</button>}
            </fieldset>
          </li>
        ))}
      </ol>
      <div><button type="button" onClick={() => setLines((ls) => [...ls, { ...BLANK }])} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">Add a line</button><p className="font-body text-sm mt-3">The price each covers every size. When some pieces are 2XL or larger, count their extra in it.</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
        <label className="font-body text-sm">Discount ($)<input className={input} name="discount" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} /></label>
        <label className="font-body text-sm">Open for (days)<input className={input} name="valid_days" inputMode="numeric" defaultValue={initial?.valid_days ?? defaults.valid_days} /></label>
        <label className="font-body text-sm">Production speed<select className={input} name="speed_tier" defaultValue={initial?.speed_tier ?? "standard"}><option value="economy">Economy</option><option value="standard">Standard</option><option value="rush">Rush</option></select></label>
      </div>
      <label className="font-body text-sm max-w-3xl">{at === "draft" ? "Note the customer reads (optional)" : "Note the customer reads, also in the email (optional)"}<textarea className={`${input} h-24 py-2`} name="note" maxLength={2000} defaultValue={initial?.note ?? ""} /></label>
      <p className="font-body" aria-live="polite">Total before shipping and tax: <strong>{money(subtotal - (toCents(discount || "0") || 0))}</strong></p>
      {at !== "draft" && <label className="font-body text-sm max-w-sm">Tell the customer by email<select className={input} name="tell" defaultValue="on"><option value="on">On: email the new price</option><option value="off">Off: no email about this change</option></select></label>}
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm text-green-800" /> : state.message && <p role="alert" className="font-body text-sm text-brand-red">{state.message}</p>}
      <div><button data-bm="primary" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{pending ? "Saving" : SAVE[at]}</button></div>
    </form>
  );
}
