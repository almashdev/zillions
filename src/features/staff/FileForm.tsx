"use client";

import type { FileFormName } from "@/features/uploads/file-forms";
import { useFileForm } from "@/features/uploads/use-file-form";
import { Said } from "@almash/kit/ui/said";

/** A form that stores a file with a note (src/features/uploads/file-forms.ts): the answer shows beside the button. */
export function FileForm({ form, label, fields = {}, accept, children }: { form: FileFormName; label: string; fields?: Record<string, string>; accept: string; /** the fields beside the file, in place of "What changed" */ children?: React.ReactNode }) {
  const { state, pending, submit } = useFileForm(form);
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3 font-body text-sm">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label>File<br /><input type="file" name="file" accept={accept} required className="mt-1" /></label>
      {children ?? <label>What changed (optional)<br /><input name="note" maxLength={500} className="mt-1 h-11 px-3 border border-brand-grey-dark bg-white" /></label>}
      <button disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : label}</button>
      {state.ok ? <Said text={state.message} at={state} className="basis-full text-green-800" /> : state.message && <p role="alert" className="basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
