import type { Metadata } from "next";
import Link from "next/link";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("This link has expired")); }

// Where an old sign-in or approval link lands: plain words and one way forward.
export default function LinkExpired() {
  return (
    <StorefrontLayout>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16 font-body">
        <h1 className="font-display text-5xl tracking-widest mb-4">This link has expired</h1>
        <p className="mb-6">For your safety, links in our emails work for a short time. Nothing is wrong with your order or your account.</p>
        <p className="flex flex-wrap gap-4"><Link href="/account/login" className="underline hover:text-brand-red">Get a new sign-in link</Link><Link href="/contact" className="underline hover:text-brand-red">Write to us</Link></p>
      </div>
    </StorefrontLayout>
  );
}
