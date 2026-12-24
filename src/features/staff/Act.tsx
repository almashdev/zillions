"use client";

import { useActionState } from "react";
import { doorAction, type ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };

/** A form that calls one door action and shows the answer beside its button. */
export function Act({ action, done, label, children, tone = "red", fields = {}, guide, ask }: { action: string; done?: string; label: string; children?: React.ReactNode; tone?: "red" | "plain"; fields?: Record<string, string>; guide?: string;
  /** a question before a step that cannot be taken back */ ask?: string }) {
  const [state, run, pending] = useActionState(doorAction, START);
  return (
    <form action={run} onSubmit={ask ? (e) => { if (!window.confirm(ask)) e.preventDefault(); } : undefined} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="_action" value={action} />
      {done && <input type="hidden" name="_done" value={done} />}
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} data-guide={guide} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm basis-full text-green-800" /> : state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
