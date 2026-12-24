"use client";

import { useActionState } from "react";
import { shopBankAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
const input = "mt-1 h-11 w-full px-3 border border-brand-grey-dark bg-white";
/** The shop owner's bank account for payouts (REQ-088): the number is encrypted on the server, only the last four shown. */
export function BankForm({ replace }: { replace: boolean }) {
  const [state, run, pending] = useActionState(shopBankAction, START);
  return (
    <form action={run} className="grid gap-3 sm:grid-cols-2 font-body">
      <label className="sm:col-span-2">Name on the account<input name="holder" required minLength={2} maxLength={120} autoComplete="organization" className={input} /></label>
      <label>Institution number (3 digits)<input name="institution_no" required inputMode="numeric" pattern="\d{3}" className={input} /></label>
      <label>Transit number (5 digits)<input name="transit_no" required inputMode="numeric" pattern="\d{5}" className={input} /></label>
      <label className="sm:col-span-2">Account number (7 to 12 digits)<input name="account_no" required inputMode="numeric" pattern="[0-9 \-]{7,16}" autoComplete="off" className={input} /></label>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button data-bm="sm" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : replace ? "Replace the bank account" : "Save the bank account"}</button>
        {state.ok ? <Said text={state.message} at={state} className="text-sm text-green-800" /> : state.message && <p role="alert" className="text-sm text-brand-red">{state.message}</p>}
      </div>
    </form>
  );
}
