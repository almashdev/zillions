"use client";

import { useActionState } from "react";
import { skusImport } from "@/server/fulfilment-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** A provider's catalogue file: style, color, size, cost, stock (optional), sku (optional), lead days (optional). */
export function SkuImport({ providerId, name }: { providerId: string; name: string }) {
  const [state, run, pending] = useActionState(skusImport, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-3 font-body text-sm">
      <input type="hidden" name="provider_id" value={providerId} />
      <label>Catalogue file for {name} (CSV)<br /><input type="file" name="file" accept=".csv,text/csv" className="mt-1" /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="replace" className="h-5 w-5" />Turn off items not in the file</label>
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Importing" : "Import"}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
