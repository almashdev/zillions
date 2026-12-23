"use client";

import { useActionState } from "react";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** A form for a server action that reads its own fields (investor key, agreement link, model assumptions). */
export function ActionForm({ run, label, children, tone = "red" }: { run: (prev: ActionState, form: FormData) => Promise<ActionState>; label: string; children?: React.ReactNode; tone?: "red" | "plain" }) {
  const [state, go, pending] = useActionState(run, START);
  return (
    <form action={go} className="flex flex-wrap items-end gap-3 font-body text-sm">
      {children}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
