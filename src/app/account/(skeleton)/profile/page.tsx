import type { Metadata } from "next";
import Link from "next/link";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ActionForm } from "@/features/investors/ActionForm";
import { call } from "@/server/db";
import { requireCustomer } from "@/server/session";
import { emailAsk, profileSave } from "@/server/parity-actions";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your profile")); }
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Name and phone, so a person on the team can reach the customer about an order. A new sign-in email counts once it is confirmed from that address.
export default async function AccountProfile() {
  const me = await requireCustomer("/account/profile");
  const p = (await call<{ email: string; name: string | null; phone: string | null }>("customer_profile", me.id)) ?? { email: me.email, name: me.name, phone: null };
  const phone = p.phone?.startsWith("+1") ? p.phone.slice(2) : (p.phone ?? "");
  return (
    <StorefrontLayout>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">{p.email}</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Your profile</h1>
        <p className="mb-6">We use these to reach you about an order.</p>
        <ActionForm run={profileSave} label="Save">
          <label className="flex flex-col gap-1 basis-full sm:basis-64">Name<input name="name" defaultValue={p.name ?? ""} maxLength={120} autoComplete="name" className={input} /></label>
          <label className="flex flex-col gap-1 basis-full sm:basis-64">Phone (10 digits)<input name="phone" defaultValue={phone} inputMode="tel" autoComplete="tel" className={input} /></label>
        </ActionForm>
        <section className="mt-10" aria-labelledby="email-h">
          <h2 id="email-h" className="font-display text-2xl tracking-widest mb-2">Your email</h2>
          <p className="mb-3">You sign in with {p.email}. To use another address, write it here. We send a link there, and it changes when you confirm it.</p>
          <ActionForm run={emailAsk} label="Send the link" tone="plain"><label className="flex flex-col gap-1 basis-full sm:basis-64">New email<input name="email" type="email" required maxLength={200} autoComplete="email" className={input} /></label></ActionForm>
        </section>
        <p className="mt-8 text-sm flex flex-wrap gap-4"><Link href="/account/orders" className="underline hover:text-brand-red">Your orders</Link><Link href="/account/notifications" className="underline hover:text-brand-red">Notifications</Link><Link href="/account/updates" className="underline hover:text-brand-red">Delete your account</Link></p>
      </div>
    </StorefrontLayout>
  );
}
