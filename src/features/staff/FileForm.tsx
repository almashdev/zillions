"use client";

import { useActionState } from "react";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** A file form for a staff action that stores a file: the answer shows beside the button. */
export function FileForm({ run, label, fields = {}, accept }: { run: (p: ActionState, f: FormData) => Promise<ActionState>; label: string; fields?: Record<string, string>; accept: string }) {
  const [state, act, pending] = useActionState(run, START);
  return (
    <form action={act} className="flex flex-wrap items-end gap-3 font-body text-sm">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label>File<br /><input type="file" name="file" accept={accept} required className="mt-1" /></label>
      <label>What changed (optional)<br /><input name="note" maxLength={500} className="mt-1 h-11 px-3 border border-brand-grey-dark bg-white" /></label>
      <button disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
