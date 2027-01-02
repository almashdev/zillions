"use client";

import { startTransition, useActionState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { ActionState } from "@/server/staff-actions";
import { FILE_FORMS, type FileFormName } from "./file-forms";

const START: ActionState = { ok: true, message: "" };
const LOST = "It did not arrive. Check your connection and try again.";

/** A form with a file: put `submit` on the form's onSubmit and show the answer beside its button. A refusal keeps what was typed; after a save
 *  the form is empty again, or with `keep` only its file is. */
export function useFileForm(name: FileFormName, keep = false) {
  const router = useRouter();
  const [state, run, pending] = useActionState(async (_prev: ActionState, el: HTMLFormElement): Promise<ActionState> => {
    const data = new FormData(el);
    if ([...data.values()].some((v) => v instanceof File && v.size > FILE_FORMS[name].bytes)) return { ok: false, message: FILE_FORMS[name].large };
    try {
      const r = await fetch(`/api/form/${name}`, { method: "POST", body: data });
      const a = (await r.json()) as Partial<ActionState>;
      if (typeof a.message !== "string") return { ok: false, message: LOST };
      if (r.ok && a.ok) { if (keep) el.querySelectorAll<HTMLInputElement>('input[type="file"]').forEach((i) => { i.value = ""; }); else el.reset(); }
      // also after a refusal: an expense can be saved while its receipt is not
      router.refresh();
      return { ok: r.ok && a.ok === true, message: a.message };
    } catch { return { ok: false, message: LOST }; }
  }, START);
  return { state, pending, submit: (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const el = e.currentTarget; startTransition(() => run(el)); } };
}
