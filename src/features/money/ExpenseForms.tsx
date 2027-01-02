"use client";

import { useActionState, startTransition, useEffect, useRef } from "react";
import { Said } from "@almash/kit/ui/said";
import { expenseAdd, expenseReceipt } from "@/server/money-actions";
import type { ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const PAPER = "application/pdf,image/png,image/jpeg";
const answer = (state: ActionState) => (state.ok ? <Said text={state.message} at={state} className="font-body text-sm basis-full text-green-800" /> : state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>);

/** A new expense, with its receipt and who paid. A refusal keeps what was typed. */
export function ExpenseForm({ categories, people, today }: { categories: Array<{ slug: string; label: string; gl: string }>; people: Array<{ id: string; name: string }>; today: string }) {
  const form = useRef<HTMLFormElement>(null), [state, run, pending] = useActionState(expenseAdd, START);
  useEffect(() => { if (state.ok && state.message) form.current?.reset(); }, [state]);
  return (
    // onSubmit, not action: React empties a form after its action, also after a refusal
    <form ref={form} onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); }} className="flex flex-wrap items-end gap-3" data-testid="expense-form">
      <label className="font-body text-sm">Date paid<br /><input name="spent_on" type="date" max={today} required className={input} /></label>
      <label className="font-body text-sm">Category<br /><select name="category" className={input}>{categories.map((c) => <option key={c.slug} value={c.slug}>{c.label} ({c.gl})</option>)}</select></label>
      <label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required placeholder="49.95" className={`${input} w-28`} /></label>
      <label className="font-body text-sm">GST/HST inside (optional)<br /><input name="tax" inputMode="decimal" placeholder="5.75" className={`${input} w-28`} /></label>
      <label className="font-body text-sm">Paid to<br /><input name="vendor" required maxLength={120} className={input} /></label>
      <label className="font-body text-sm">Who paid<br /><select name="paid_by" className={input}><option value="">The company</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="font-body text-sm">Note (optional)<br /><input name="note" maxLength={300} className={input} /></label>
      <label className="font-body text-sm max-w-full">Receipt: a PDF or a photo<br /><input type="file" name="file" accept={PAPER} className="mt-1 max-w-full" /></label>
      <button data-bm="sm" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs bg-brand-red text-white hover:bg-brand-red-dark disabled:opacity-60">{pending ? "Saving" : "Add the expense"}</button>
      {answer(state)}
    </form>
  );
}

/** The receipt of an expense that is on the list. */
export function ReceiptForm({ id }: { id: string }) {
  const [state, run, pending] = useActionState(expenseReceipt, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2 font-body text-sm">
      <input type="hidden" name="id" value={id} />
      <label className="max-w-full">PDF or photo<br /><input type="file" name="file" accept={PAPER} required className="mt-1 max-w-full" /></label>
      <button data-bm="sm" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : "Save the receipt"}</button>
      {answer(state)}
    </form>
  );
}
