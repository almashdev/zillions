"use client";

import { PostalInput } from "@/features/forms/PostalInput";
import { useActionState } from "react";
import { AppleRelayNote } from "@almash/kit/forms/relay-note";
import type { ActionState } from "@/server/staff-actions";
import { METHOD, PROVINCES } from "./labels";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";
const dollars = (c: number | undefined) => (c === undefined ? "" : (c / 100).toFixed(2));
export interface ShopFormValues {
  id?: string; name?: string; contact_name?: string | null; phone?: string | null; address?: Record<string, string>; capabilities?: string[]; service_provinces?: string[];
  capacity_per_day?: number; turnaround_days?: number | null; rates?: Array<{ method: string; unit_cents: number; extra_location_cents: number; setup_cents: number }>; members?: Array<{ email: string; role: string }>; is_test?: boolean;
}

/** The print shop profile: address (where blanks go), methods and rates, capacity and area. Used by the shop owner and Admin. */
export function ShopForm({ action, v, admin = false, isNew = false }: { action: (s: ActionState, f: FormData) => Promise<ActionState>; v: ShopFormValues; admin?: boolean; isNew?: boolean }) {
  const [state, run, pending] = useActionState(action, START);
  const rate = (m: string) => v.rates?.find((r) => r.method === m);
  const a = v.address ?? {};
  return (
    <form action={run} className="flex flex-col gap-5 font-body text-sm" data-testid="shop-form">
      {v.id && <input type="hidden" name="id" value={v.id} />}
      {isNew && (
        <fieldset className="grid sm:grid-cols-3 gap-3"><legend className="font-semibold mb-2">New shop</legend>
          <label>Shop name<input name="name" required className={input} /></label>
          <label>Web name (letters, numbers, dashes)<input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,40}" title="Small letters, numbers and dashes, no spaces" className={input} /></label>
          <label>Owner email<input id="shop-owner-email" name="email" type="email" required className={input} /><AppleRelayNote inputId="shop-owner-email" className="font-body text-xs text-brand-grey-dark" /></label>
        </fieldset>
      )}
      {!isNew && admin && <label>Shop name<input name="name" defaultValue={v.name} className={input} /></label>}
      <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="font-semibold mb-2">Contact</legend>
        <label>Contact person<input name="contact_name" defaultValue={v.contact_name ?? ""} autoComplete="name" className={input} /></label>
        <label>Phone<input name="phone" defaultValue={v.phone ?? ""} autoComplete="tel" className={input} /></label>
      </fieldset>
      <fieldset className="grid sm:grid-cols-2 gap-3"><legend className="font-semibold mb-2">Delivery address for blanks</legend>
        <label className="sm:col-span-2">Street<input name="line1" defaultValue={a.line1 ?? ""} autoComplete="address-line1" className={input} /></label>
        <label className="sm:col-span-2">Unit (optional)<input name="line2" defaultValue={a.line2 ?? ""} autoComplete="address-line2" className={input} /></label>
        <label>Postal code<PostalInput defaultValue={a.postal_code ?? ""} autoComplete="postal-code" className={input} /></label>
        <label>City<input name="city" defaultValue={a.city ?? ""} autoComplete="address-level2" className={input} /></label>
        <label>Province<select name="province" defaultValue={a.province ?? "ON"} className={input}>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></label>
      </fieldset>
      <fieldset><legend className="font-semibold mb-2">Methods and your price per piece to Zillions (blanks are supplied)</legend>
        <div role="region" aria-label="Rates" tabIndex={0} className="overflow-x-auto -mx-1 px-1"><table className="w-full"><caption className="sr-only">Rates by method</caption>
          <thead><tr className="text-left"><th scope="col" className="py-1">Method</th><th scope="col" className="pr-1">Per piece ($)</th><th scope="col" className="pr-1">Each extra location ($)</th><th scope="col" className="pr-1">Setup per job ($)</th></tr></thead>
          <tbody>{Object.entries(METHOD).map(([m, label]) => (
            <tr key={m} className="border-t border-brand-grey-dark">
              <th scope="row" className="py-2 text-left font-normal"><label className="flex items-center gap-2 sm:whitespace-nowrap"><input type="checkbox" name={`cap_${m}`} defaultChecked={v.capabilities?.includes(m)} className="h-5 w-5 shrink-0" />{label}</label></th>
              <td><input name={`rate_${m}`} inputMode="decimal" aria-label={`${label} per piece`} defaultValue={dollars(rate(m)?.unit_cents)} className={`${input} max-w-28 max-sm:px-1.5 max-sm:min-w-14`} /></td>
              <td><input name={`extra_${m}`} inputMode="decimal" aria-label={`${label} each extra location`} defaultValue={dollars(rate(m)?.extra_location_cents)} className={`${input} max-w-28 max-sm:px-1.5 max-sm:min-w-14`} /></td>
              <td><input name={`setup_${m}`} inputMode="decimal" aria-label={`${label} setup per job`} defaultValue={dollars(rate(m)?.setup_cents)} className={`${input} max-w-28 max-sm:px-1.5 max-sm:min-w-14`} /></td>
            </tr>))}</tbody></table></div>
      </fieldset>
      <fieldset className="grid sm:grid-cols-3 gap-3"><legend className="font-semibold mb-2">Capacity and area</legend>
        <label>Pieces a day<input name="capacity_per_day" inputMode="numeric" defaultValue={v.capacity_per_day ?? 100} className={input} /></label>
        <label>Days to print a job<input name="turnaround_days" inputMode="numeric" defaultValue={v.turnaround_days ?? ""} className={input} /></label>
        <label>Ships to (provinces, empty for all Canada)<input name="service_provinces" defaultValue={(v.service_provinces ?? []).join(", ")} className={input} /></label>
      </fieldset>
      {admin && !isNew && <label>Staff of the shop who may sign in (emails)<textarea name="members" defaultValue={(v.members ?? []).filter((m) => m.role === "staff").map((m) => m.email).join(", ")} className={`${input} h-20 py-2`} /></label>}
      {admin && !isNew && <label className="flex items-center gap-2"><input type="checkbox" name="is_test" defaultChecked={!!v.is_test} role="switch" className="switch" />Test shop: its emails go to the test inbox and it is never texted</label>}
      <div className="flex flex-wrap items-center gap-3">
        <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : isNew ? "Add the shop" : "Save"}</button>
        {state.ok ? <Said text={state.message} at={state} className="text-green-800" /> : state.message && <p role="alert" className="text-brand-red">{state.message}</p>}
      </div>
    </form>
  );
}
