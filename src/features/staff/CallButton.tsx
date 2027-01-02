"use client";

import { useActionState } from "react";
import { callLead, type ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };

/** Call on the shared line: opens the call in the Almash hub's browser phone. Greet with your own name. */
export function CallButton({ of }: { of: { id: string } | { customer: string } | { order: string } }) {
  const [state, run, pending] = useActionState(callLead, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-2" data-testid="call-shared-line">
      {Object.entries(of).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 bg-brand-red text-white hover:bg-brand-red-dark">{pending ? "Opening" : "Call"}</button>
      {state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
