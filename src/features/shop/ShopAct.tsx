"use client";

import { useActionState } from "react";
import { shopJobAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** One action on a job in the print shop portal; the answer shows beside the button. */
export function ShopAct({ id, step, label, tone = "red", children }: { id: string; step: string; label: string; tone?: "red" | "plain"; children?: React.ReactNode }) {
  const [state, run, pending] = useActionState(shopJobAction, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="_do" value={step} />
      {children}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm basis-full text-green-800" /> : state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
