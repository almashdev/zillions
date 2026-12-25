"use client";

import { useActionState, useState } from "react";
import { shopJobAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { useUploads } from "@almash/kit/uploads";
import { shotsOnTheWay, uploads, type ShopStepSave } from "@/features/uploads/queue";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
/** One action on a job in the print shop portal; the answer shows beside the button. A step waits for quality check photos that are
 *  still on their way, and the person does not: the database takes the step only when they are there. */
export function ShopAct({ id, number, step, label, tone = "red", children }: { id: string; number: string; step: string; label: string; tone?: "red" | "plain"; children?: React.ReactNode }) {
  const [state, run, pending] = useActionState(shopJobAction, START);
  const [out, setOut] = useState(false);
  useUploads(uploads);
  const later = uploads.finishes.some((f) => f.group === `step:${id}` && (f.args as ShopStepSave).step === step);
  function wait(e: React.FormEvent<HTMLFormElement>) {
    setOut(false);
    if (step === "issue" || !shotsOnTheWay(id)) return;
    e.preventDefault();
    const fields = [...new FormData(e.currentTarget).entries()].flatMap(([k, v]): Array<[string, string]> => (typeof v === "string" && !k.startsWith("$") ? [[k, v]] : []));
    setOut(!uploads.finishWhenSent({ group: `step:${id}`, kind: "shopStep", args: { id, step, fields } satisfies ShopStepSave, label: `Job ${number}`, href: `/shop/jobs/${id}` }));
  }
  return (
    <form action={run} onSubmit={wait} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="_do" value={step} />
      {children}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className={`h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60 ${tone === "red" ? "bg-brand-red text-white hover:bg-brand-red-dark" : "border border-brand-black hover:border-brand-red hover:text-brand-red"}`}>{pending ? "Saving" : label}</button>
      {later && <p role="status" className="font-body text-sm basis-full">Saved when your photos arrive. You can carry on.</p>}
      {out && <p role="alert" className="font-body text-sm basis-full text-brand-red">{uploads.words.signIn}</p>}
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm basis-full text-green-800" /> : state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
