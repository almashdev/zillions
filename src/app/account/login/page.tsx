import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { SignInForm } from "@/features/account/SignInForm";
import { AlmashSignInButton } from "@almash/kit/customer-login/button";
import { almashLoginOn, almashNotice } from "@/server/almash-login";
import { currentTenant } from "@/server/tenant";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Sign in")); }

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string; next?: string; almash?: string }> }) {
  const [sp, tenant] = await Promise.all([searchParams, currentTenant()]);
  // the shared Almash login: only on the Zillions site, and only while the hub has it switched on
  const own = tenant?.is_platform === true, almash = own && (await almashLoginOn()), notice = own ? almashNotice(sp.almash) : null;
  return (
    <StorefrontLayout>
      <div className="max-w-md mx-auto px-4 py-16">
        <p className="label-red mb-2">Your account</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Sign in</h1>
        <p className="font-body text-brand-black/70 mb-6">Enter your email and we send you a sign-in link. There is no password to remember. New here? The same link creates your account.</p>
        {sp.expired && <p role="alert" className="border-l-4 border-brand-red bg-brand-grey px-4 py-3 font-body text-sm mb-4">That sign-in link has expired or was already used. Ask for a new one below.</p>}
        {notice && <p role="status" className="border-l-4 border-brand-black bg-brand-grey px-4 py-3 font-body text-sm mb-4">{notice}</p>}
        <SignInForm next={sp.next} />
        {almash && <div className="mt-6 border-t border-brand-grey-dark pt-6">
          <AlmashSignInButton next={sp.next ?? "/account/orders"} className="flex min-h-12 items-center justify-center border border-brand-black px-4 py-2 text-center font-subheading text-sm font-semibold uppercase tracking-widest hover:bg-brand-black hover:text-white" />
          <p className="font-body text-sm text-brand-black/70 mt-3">One login for every Almash brand. Zillions gets your email address and nothing else.</p>
        </div>}
      </div>
    </StorefrontLayout>
  );
}
