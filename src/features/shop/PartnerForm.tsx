"use client";

import { useActionState } from "react";
import { AppleRelayNote } from "@almash/kit/forms/relay-note";
import { partnerSaveAction } from "@/server/partner-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

/** Add a referral partner, or change one (with `id`). */
export function PartnerForm({ id, defaults }: { id?: string; defaults?: { name: string; email: string; commission_pct: number; status: string } }) {
  const [state, run, pending] = useActionState(partnerSaveAction, START);
  return (
    <form action={run} className="flex flex-wrap items-end gap-3">
      {id && <input type="hidden" name="id" value={id} />}
      <label className="font-body text-sm">Name<br /><input name="name" required={!id} defaultValue={defaults?.name} className={input} maxLength={120} /></label>
      <label className="font-body text-sm">Email<br /><input id="partner-email" name="email" type="email" required={!id} defaultValue={defaults?.email} className={input} /><AppleRelayNote inputId="partner-email" className="font-body text-xs text-brand-grey-dark" /></label>
      {!id && <label className="font-body text-sm">Link code (zillions.ink/r/...)<br /><input name="code" required pattern="[a-z0-9][a-z0-9\-]{2,29}" title="Small letters, numbers and dashes, no spaces" className={input} placeholder="teamgear" /></label>}
      {!id && <label className="font-body text-sm">Kind<br /><select name="kind" className={input}><option value="referral">Referral</option><option value="agency">Agency</option><option value="reseller">Reseller</option><option value="creator">Creator</option></select></label>}
      <label className="font-body text-sm">Commission %<br /><input name="commission_pct" inputMode="decimal" defaultValue={defaults?.commission_pct} placeholder="10" className={`${input} w-24`} /></label>
      {id && <label className="font-body text-sm">Status<br /><select name="status" defaultValue={defaults?.status} className={input}><option value="active">Active</option><option value="paused">Paused</option><option value="ended">Ended</option></select></label>}
      {id && <label className="font-body text-sm flex gap-2 items-center h-11"><input type="checkbox" name="new_key" />Send a new private link</label>}
      <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : id ? "Save" : "Add partner"}</button>
      {state.ok ? <Said text={state.message} at={state} className="font-body text-sm basis-full text-green-800" /> : state.message && <p role="alert" className="font-body text-sm basis-full text-brand-red">{state.message}</p>}
    </form>
  );
}
