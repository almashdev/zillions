import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { MySize } from "@/features/sizes/MySize";
import { call } from "@/server/db";
import { LIST_TOKEN, type SizeList } from "@/server/sizes";
import { longDay } from "@/lib/clock";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your size")); }
export const dynamic = "force-dynamic";

// A team member's page of a size list: one item, a name, a size. Nobody signs in and nobody sees another person's entry.
export default async function SizePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = LIST_TOKEN.test(token) ? await call<SizeList | null>("size_list_view", token) : null;
  if (!l) notFound();
  return (
    <StorefrontLayout>
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 font-body">
        <p className="label-red mb-2">Team order</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-2">What is your size?</h1>
        <p className="text-lg mb-1 font-semibold break-words">{l.title}</p>
        <p className="mb-6 text-brand-black/70">{l.color ? `${l.color}. ` : ""}{l.open && l.closes_on ? `Answer by ${longDay(l.closes_on)}.` : ""}</p>
        <MySize token={token} first={l} />
      </div>
    </StorefrontLayout>
  );
}
