"use client";

import { useActionState } from "react";
import { payoutFileImport } from "@/server/money-actions";
import type { ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };
/** The card provider's itemized payout report (CSV): each line is tied to its payment and its fee becomes money out. */
export function PayoutFileImport() {
  const [state, run, pending] = useActionState(payoutFileImport, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-3 font-body text-sm">
      <label>Payout report (CSV)<br /><input type="file" name="file" accept=".csv,text/csv" required className="mt-1" /></label>
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Importing" : "Import the file"}</button>
      {state.message && <p role={state.ok ? "status" : "alert"} className={`basis-full ${state.ok ? "text-green-800" : "text-brand-red"}`}>{state.message}</p>}
    </form>
  );
}
