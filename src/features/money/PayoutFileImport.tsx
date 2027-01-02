"use client";

import { useFileForm } from "@/features/uploads/use-file-form";
import { Said } from "@almash/kit/ui/said";

/** The card provider's itemized payout report (CSV): each line is tied to its payment and its fee becomes money out. */
export function PayoutFileImport() {
  const { state, pending, submit } = useFileForm("payout-file");
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 font-body text-sm">
      <label>Payout report (CSV)<br /><input type="file" name="file" accept=".csv,text/csv" required className="mt-1" /></label>
      <button disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Importing" : "Import the file"}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
