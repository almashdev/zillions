"use client";

import { useActionState } from "react";
import { shopDomainCancelAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };

/** Stop the own domain plan: it stays on to the end of the paid month. */
export function DomainStop() {
  const [state, run, pending] = useActionState(shopDomainCancelAction, START);
  return (
    <form action={run} className="flex flex-wrap items-center gap-3">
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Stopping" : "Stop my own domain"}</button>
      {state.message && <p role={state.ok ? "status" : "alert"} className={`font-body text-sm basis-full ${state.ok ? "text-green-800" : "text-brand-red"}`}>{state.message}</p>}
    </form>
  );
}
