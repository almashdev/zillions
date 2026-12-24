import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { PlainLayout } from "@/features/layout/PlainLayout";
import { currentTenant } from "@/server/tenant";
import { call } from "@/server/db";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Unsubscribe")); }

// One click from a marketing email: the link's token withdraws Zillions marketing consent for that address. Emails
// about an order still arrive. An RFC 8058 one-click post to the same address runs this page too.
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t ?? "";
  const r = /^[0-9a-f]{48}$/.test(t) ? await call<{ ok: boolean }>("unsubscribe", t) : { ok: false };
  const name = (await currentTenant())?.name ?? "Zillions";
  return (
    <PlainLayout><div className="max-w-lg mx-auto px-4 py-20 text-center">
      <h1 className="font-display text-4xl tracking-widest mb-4">{r.ok ? "You are unsubscribed" : "This link has expired"}</h1>
      <p className="font-body">{r.ok ? `You will get no more news and offers from ${name}. Emails about your orders still arrive.` : `Use the unsubscribe link in a recent ${name} email, or reply to it and we will remove you.`}</p>
      <p className="mt-6"><Link href="/" className="underline hover:text-brand-red">Back to {name}</Link></p>
    </div></PlainLayout>
  );
}
