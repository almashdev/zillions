"use client";

import { useActionState, useState } from "react";
import { AppleRelayNote } from "@almash/kit/forms/relay-note";
import { invoiceMove, invoiceSave } from "@/server/money-actions";
import type { ActionState } from "@/server/staff-actions";
import { typedSums } from "./invoice-sums";

const START: ActionState = { ok: true, message: "" };
const cad = (c: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(c / 100);
type Line = { what: string; qty: string; price: string };
const BLANK: Line = { what: "", qty: "1", price: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";

/** The draft of an invoice without an order: who, the lines, the tax of the province and the due day. The total shows while typing. */
export function InvoiceForm({ id, today, provinces, initial }: { id: string; today: string; provinces: Array<{ code: string; name: string; tax_bps: number; pst_bps: number }>;
  initial: { name: string; company: string; email: string; address: string; province: string; due_on: string; po: string; note: string; no_tax_why: string; lines: Line[] } }) {
  const [state, run, pending] = useActionState(invoiceSave, START);
  const [v, setV] = useState(initial), [noTax, setNoTax] = useState(initial.no_tax_why !== "");
  const set = (k: Exclude<keyof typeof initial, "lines">) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  const edit = (i: number, k: keyof Line, t: string) => setV((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, [k]: t } : l)) }));
  const p = provinces.find((x) => x.code === v.province), sums = typedSums(v.lines, noTax ? null : p ?? null);
  return (
    <form action={run} className="flex flex-col gap-5 max-w-3xl" data-testid="invoice-form">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="lines" value={JSON.stringify(v.lines)} />
      <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <legend className="font-subheading text-xs uppercase tracking-widest mb-2">Who it is for</legend>
        <label className="font-body text-sm">Name<input className={input} name="name" value={v.name} onChange={set("name")} required maxLength={120} autoComplete="off" /></label>
        <label className="font-body text-sm">Company (optional)<input className={input} name="company" value={v.company} onChange={set("company")} maxLength={120} autoComplete="off" /></label>
        <div><label className="font-body text-sm">Email<input id="rl-invoice" className={input} name="email" type="email" value={v.email} onChange={set("email")} required maxLength={254} autoComplete="off" /></label><AppleRelayNote inputId="rl-invoice" className="font-body text-xs text-brand-grey-dark" /></div>
        <label className="font-body text-sm">Province (it sets the tax)<select className={input} name="province" value={v.province} onChange={set("province")}>{provinces.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
        <label className="font-body text-sm sm:col-span-2">Address (optional)<textarea className={`${input} h-20 py-2`} name="address" value={v.address} onChange={set("address")} maxLength={400} /></label>
      </fieldset>
      <ol className="flex flex-col gap-4">{v.lines.map((l, i) => (
        <li key={i} className="bg-white border border-brand-grey-dark p-4"><fieldset className="grid grid-cols-2 sm:grid-cols-12 gap-3">
          <legend className="font-subheading text-xs uppercase tracking-widest mb-2">Line {i + 1}</legend>
          <label className="col-span-2 sm:col-span-6 font-body text-sm">What it is for<input className={input} value={l.what} onChange={(e) => edit(i, "what", e.target.value)} maxLength={200} placeholder="Booth set up" /></label>
          <label className="sm:col-span-2 font-body text-sm">How many<input className={input} inputMode="decimal" value={l.qty} onChange={(e) => edit(i, "qty", e.target.value)} /></label>
          <label className="sm:col-span-4 font-body text-sm">Price each ($)<input className={input} inputMode="text" value={l.price} onChange={(e) => edit(i, "price", e.target.value)} placeholder="480.25" /></label>
          {v.lines.length > 1 && <button type="button" onClick={() => setV((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))} className="col-span-2 sm:col-span-12 justify-self-start underline font-body text-sm h-11">Remove line {i + 1}</button>}
        </fieldset></li>))}</ol>
      <div>{v.lines.length < 40 && <button type="button" onClick={() => setV((x) => ({ ...x, lines: [...x.lines, { ...BLANK }] }))} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">Add a line</button>}<p className="font-body text-sm mt-3">A discount is a line with a minus, like -20.</p></div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="font-body text-sm">Pay by<input className={input} name="due_on" type="date" min={today} value={v.due_on} onChange={set("due_on")} required /></label>
        <label className="font-body text-sm">Their reference (optional)<input className={input} name="po" value={v.po} onChange={set("po")} maxLength={60} placeholder="PO 1042" /></label>
      </div>
      <div className="flex flex-col gap-3">
        <label className="font-body text-sm flex items-center gap-2 min-h-11"><input type="checkbox" name="no_tax" checked={noTax} onChange={(e) => setNoTax(e.target.checked)} className="h-5 w-5" />No sales tax on this one</label>
        {noTax && <label className="font-body text-sm max-w-md">Why, as the customer reads it<input className={input} name="no_tax_why" value={v.no_tax_why} onChange={set("no_tax_why")} required maxLength={200} placeholder="Outside Canada" /></label>}
      </div>
      <label className="font-body text-sm">Note the customer reads (optional)<textarea className={`${input} h-24 py-2`} name="note" value={v.note} onChange={set("note")} maxLength={600} /></label>
      <p className="font-body" aria-live="polite" data-testid="invoice-total">Before tax {cad(sums.subtotal)}, tax {cad(sums.tax)}. Total: <strong>{cad(sums.total)}</strong></p>
      {state.message && !state.ok && <p role="alert" className="font-body text-sm text-brand-red">{state.message}</p>}
      <div><button data-bm="primary" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{pending ? "Saving" : "Save the draft"}</button><p className="font-body text-sm mt-2">Nothing goes out until you press Send on the next page.</p></div>
    </form>
  );
}

/** A copy of an invoice, or a draft thrown away: another page opens after it. */
export function InvoiceMove({ id, what, label, ask }: { id: string; what: "copy" | "discard"; label: string; ask?: string }) {
  const [state, run, pending] = useActionState(invoiceMove, START);
  return (
    <form action={run} onSubmit={ask ? (e) => { if (!window.confirm(ask)) e.preventDefault(); } : undefined}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="do" value={what} />
      <button data-bm="sm" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red disabled:opacity-60">{pending ? "One moment" : label}</button>
      {state.message && !state.ok && <p role="alert" className="font-body text-sm text-brand-red mt-2">{state.message}</p>}
    </form>
  );
}
