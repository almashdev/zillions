import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ActionForm } from "@/features/investors/ActionForm";
import { emailConfirm } from "@/server/parity-actions";
import { EMAIL_LINK } from "@/lib/email-link";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Confirm your new email")); }

// The link of the emails "Confirm your new email" and "Join your two accounts". The button does it, not the visit: a mail scanner that opens the link changes nothing.
export default async function ConfirmEmail({ searchParams }: { searchParams: Promise<{ t?: string; join?: string }> }) {
  const q = await searchParams, t = q.t ?? "", ok = /^[A-Za-z0-9_-]{20,100}$/.test(t), w = q.join ? EMAIL_LINK.join : EMAIL_LINK.change;
  return (
    <StorefrontLayout>
      <div className="max-w-lg mx-auto px-4 py-20 font-body">
        <h1 className="font-display text-4xl tracking-widest mb-4">{(ok ? w : EMAIL_LINK.broken).title}</h1>
        <p className="mb-6">{(ok ? w : EMAIL_LINK.broken).text}</p>
        {ok && <ActionForm run={emailConfirm} label={w.button}><input type="hidden" name="t" value={t} /></ActionForm>}
        <p className="mt-8 text-sm"><Link href="/account/profile" className="underline hover:text-brand-red">Your profile</Link></p>
      </div>
    </StorefrontLayout>
  );
}
