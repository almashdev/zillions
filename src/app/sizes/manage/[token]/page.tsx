import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { SizeManager } from "@/features/sizes/SizeManager";
import { call } from "@/server/db";
import { MANAGE_TOKEN, type ManagedList } from "@/server/sizes";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Team sizes")); }
export const dynamic = "force-dynamic";

// The organizer's private page of a size list: the link for the team, who answered, and one button that uses the sizes.
export default async function ManageSizes({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const l = MANAGE_TOKEN.test(token) ? await call<ManagedList | null>("size_list_manage", token) : null;
  if (!l) notFound();
  const h = await headers(), host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0]!.trim();
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">Team sizes{l.quote_number ? `, quote ${l.quote_number}` : ""}</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-2 break-words">{l.title}</h1>
        <p className="mb-8 text-brand-black/70">{l.color ? `${l.color}. ` : ""}Each person opens the link and picks a size. You see the count here.</p>
        <SizeManager token={token} first={l} share={`${h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https")}://${host}/sizes/${l.token}`} />
      </div>
    </StorefrontLayout>
  );
}
