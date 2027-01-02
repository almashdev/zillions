import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ActionForm } from "@/features/investors/ActionForm";
import { emailConfirm } from "@/server/parity-actions";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Confirm your new email")); }

// The link of the email "Confirm your new email". The button changes it, not the visit: a mail scanner that opens the link changes nothing.
export default async function ConfirmEmail({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t ?? "", ok = /^[A-Za-z0-9_-]{20,100}$/.test(t);
  return (
    <StorefrontLayout>
      <div className="max-w-lg mx-auto px-4 py-20 font-body">
        <h1 className="font-display text-4xl tracking-widest mb-4">{ok ? "Confirm your new email" : "This link is not complete"}</h1>
        <p className="mb-6">{ok ? "Press the button and you sign in with this address from now on. Other devices are signed out." : "Open it again from the email, or ask for a new one in your profile."}</p>
        {ok && <ActionForm run={emailConfirm} label="Confirm this address"><input type="hidden" name="t" value={t} /></ActionForm>}
        <p className="mt-8 text-sm"><Link href="/account/profile" className="underline hover:text-brand-red">Your profile</Link></p>
      </div>
    </StorefrontLayout>
  );
}
