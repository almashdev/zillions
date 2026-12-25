"use client";

import { useActionState } from "react";
import { purchaseOrderAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full sm:w-auto";
/** The provider's three answers on its purchase order page. */
export function PoForm({ token, step }: { token: string; step: "confirm" | "shipped" | "problem" }) {
  const [state, run, pending] = useActionState(purchaseOrderAction, START);
  const label = { confirm: "Confirm the order", shipped: "Save the tracking", problem: "Report the problem" }[step];
  return (
    <form action={run} className="flex flex-wrap items-end gap-3 font-body text-sm">
      <input type="hidden" name="token" value={token} /><input type="hidden" name="_do" value={step} />
      {step === "confirm" && <><label className="w-full sm:w-auto">Arrives at the shop on<br /><input type="date" name="expected_on" className={input} /></label><label className="w-full sm:w-auto">Your order number<br /><input name="provider_ref" className={input} /></label></>}
      {step === "shipped" && <><label className="w-full sm:w-auto">Carrier<br /><input name="carrier" className={input} /></label><label className="w-full sm:w-auto">Tracking number<br /><input name="tracking" required className={input} /></label></>}
      {step === "problem" && <label className="basis-full">What is the problem (for example, which size is out of stock)<br /><textarea name="note" className={`${input} sm:w-full h-24 py-2`} maxLength={2000} /></label>}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${step === "problem" ? "border border-brand-black" : "bg-brand-red text-white"}`}>{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
