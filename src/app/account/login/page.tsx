import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { SignInForm } from "@/features/account/SignInForm";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Sign in")); }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <StorefrontLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <p className="label-red mb-2">Your account</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Sign in</h1>
        <p className="font-body text-brand-black/70 mb-6">Enter your email and we send you a sign-in link. There is no password to remember. New here? The same link creates your account.</p>
        {sp.expired && <p role="alert" className="border-l-4 border-brand-red bg-brand-grey px-4 py-3 font-body text-sm mb-4">That sign-in link has expired or was already used. Ask for a new one below.</p>}
        <SignInForm next={sp.next} />
      </div>
    </StorefrontLayout>
  );
}
