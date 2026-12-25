"use client";

import { useActionState } from "react";
import { PlanPicker } from "@almash/kit/plans";
import "@almash/kit/plans/plans.css";
import { shopPlanAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { PLAN_WORDS, type ShopPlan } from "./plan-words";

const START: ActionState = { ok: true, message: "" };

/** Free and Pro side by side with the one thing the owner can do. With cards off, a press on an overdue payment says so. */
export function PlanPanel({ plan, oldPlan }: { plan: ShopPlan; oldPlan: "running" | "stopped" | null }) {
  const [state, run, pending] = useActionState(shopPlanAction, START);
  return (
    <div className="zil-plans" aria-busy={pending}>
      {plan.note && <p className="font-body text-sm mb-4 border-l-4 border-brand-black bg-brand-grey px-4 py-3" data-testid="plan-note">{plan.note}</p>}
      <PlanPicker d={plan.data} words={PLAN_WORDS} action={run} message={state.message ? { ok: state.ok, text: state.message } : null} />
      {oldPlan === "running" && <form action={run} className="mt-4"><input type="hidden" name="do" value="cancel" />
        <button disabled={pending} title={pending ? "One moment: this is still working." : undefined} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Stopping" : "Stop my own domain"}</button></form>}
    </div>
  );
}
