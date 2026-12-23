"use client";

import { useActionState } from "react";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** A form for one of a person's own actions (choices, terms, details). The button shows it is busy, a saved form shows
 *  its tick, and a refusal is said in plain words beside the button, with what was typed kept. */
export function SelfForm({ run, label, children, tone = "red", className = "flex flex-col gap-4", fields = {} }: {
  run: (prev: ActionState, form: FormData) => Promise<ActionState>; label: string; children?: React.ReactNode; tone?: "red" | "plain"; className?: string; fields?: Record<string, string> }) {
  const [state, go, pending] = useActionState(run, START);
  return (
    <form action={go} className={`${className} font-body text-sm min-w-0`}>
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} aria-busy={pending} data-bl-busy={pending ? "" : undefined}
          className={`mo-ripple min-h-11 px-5 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{pending ? "Saving" : label}</button>
        {state.message && (state.ok ? <Said text={state.message} at={state} className="zil-ok text-green-800" /> : <p role="alert" className="text-brand-red">{state.message}</p>)}
      </div>
    </form>
  );
}
