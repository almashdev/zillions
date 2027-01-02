"use client";

import { useActionState } from "react";
import { doorAction, type ActionState } from "@/server/staff-actions";

const START: ActionState = { ok: true, message: "" };

/** The number of a person, for a role that sees it in part only (0236). Each press is written down; the number then stays in place of the button. */
export function ShowNumber({ of }: { of: { id: string } | { customer: string } | { order: string } }) {
  const [state, run, pending] = useActionState(doorAction, START);
  if (state.ok && state.message) return <p role="status" className="font-body font-semibold">{state.message}</p>;
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="_action" value="phone_show" />
      {Object.entries(of).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <button data-bm="sm" disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 border border-brand-black">Show the number</button>
      {!state.ok && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
