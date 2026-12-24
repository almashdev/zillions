"use client";

import { useActionState } from "react";
import { AppleRelayNote } from "@almash/kit/forms/relay-note";
import { shopStoreAction } from "@/server/shop-actions";
import type { ActionState } from "@/server/staff-actions";
import { Said } from "@almash/kit/ui/said";

const START: ActionState = { ok: true, message: "" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";
export interface StoreValues { slug?: string; name?: string; tagline?: string | null; brand_colors?: { primary: string; secondary: string }; contact_email?: string; contact_phone?: string | null; markup_pct?: number; custom_domain?: string | null; logo_url?: string | null }

/** Open or change the shop's own branded store. */
export function StoreForm({ v, isNew, defaultMarkup, maxMarkup, root }: { v: StoreValues; isNew: boolean; defaultMarkup: number; maxMarkup: number; root: string }) {
  const [state, run, pending] = useActionState(shopStoreAction, START);
  return (
    <form action={run} className="flex flex-col gap-4 font-body text-sm" data-testid="store-form">
      <div className="grid sm:grid-cols-2 gap-3">
        {isNew && <label className="sm:col-span-2">Store address: letters, numbers and dashes, at {root}<input name="slug" required pattern="[a-z0-9][a-z0-9\-]{1,40}" title="Small letters, numbers and dashes, no spaces" className={input} placeholder="yourshop" /></label>}
        <label>Store name<input name="name" defaultValue={v.name ?? ""} required className={input} /></label>
        <label>One line about your store (optional)<input name="tagline" defaultValue={v.tagline ?? ""} maxLength={160} className={input} /></label>
        <label>Main colour<input type="color" name="primary" defaultValue={v.brand_colors?.primary ?? "#cc0000"} className="block mt-1 h-11 w-24 border border-brand-grey-dark" /></label>
        <label>Second colour<input type="color" name="secondary" defaultValue={v.brand_colors?.secondary ?? "#0a0a0a"} className="block mt-1 h-11 w-24 border border-brand-grey-dark" /></label>
        <label>Logo (PNG or JPEG, up to 2 MB)<input type="file" name="logo" accept="image/png,image/jpeg" className="mt-1" /></label>
        <label>Your markup over our price, in percent (0 to {maxMarkup})<input name="markup_pct" inputMode="decimal" defaultValue={String(v.markup_pct ?? defaultMarkup)} className={input} /></label>
        <label>Customer email for your store<input id="store-email" name="contact_email" type="email" defaultValue={v.contact_email ?? ""} className={input} /><AppleRelayNote inputId="store-email" className="font-body text-xs text-brand-grey-dark" /></label>
        <label>Customer phone (optional)<input name="contact_phone" defaultValue={v.contact_phone ?? ""} className={input} /></label>
        <label className="sm:col-span-2">Your own domain (optional, like shop.yourname.com)<input name="custom_domain" defaultValue={v.custom_domain ?? ""} className={input} /></label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button data-bm="sm" disabled={pending} title={pending ? 'One moment: this is still working.' : undefined} className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60">{pending ? "Saving" : isNew ? "Open my store" : "Save the store"}</button>
        {state.ok ? <Said text={state.message} at={state} className="text-green-800" /> : state.message && <p role="alert" className="text-brand-red">{state.message}</p>}
      </div>
    </form>
  );
}
