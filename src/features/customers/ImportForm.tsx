"use client";

import { useActionState } from "react";
import { importCustomers } from "@/server/customer-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };

/** Import customers from a CSV file or pasted rows. The header row names the columns: email, name, phone, notes. */
export function ImportForm() {
  const [state, run, pending] = useActionState(importCustomers, START);
  return (
    <form action={run} className="flex flex-col gap-3 max-w-2xl min-w-0">
      <label className="font-body text-sm min-w-0">CSV file<br /><input type="file" name="file" accept=".csv,text/csv" className="font-body text-sm py-2 w-full max-w-full" /></label>
      <label className="font-body text-sm min-w-0">Or paste the rows (the first row is the header)<br />
        <textarea name="rows" className="w-full h-28 px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" placeholder={"email,name,phone,notes\njo@example.test,Jo Sample,416 555 0100,Met at the trade show"} /></label>
      <p className="font-body text-sm text-brand-black/80">Columns: email (needed), name, phone, notes. At most 2,000 people a time. Importing does not add anyone to marketing.</p>
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm text-green-800" /> : state.message && <p role="alert" className="font-body text-sm text-brand-red">{state.message}</p>}
      <div><button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Importing" : "Import"}</button></div>
    </form>
  );
}
