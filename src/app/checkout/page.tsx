import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { CheckoutForm } from "@/features/checkout/CheckoutForm";
import { checkoutProvider } from "@/server/checkout";
import { siteData } from "@/server/settings";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Checkout")); }

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const { tax } = await siteData();
  return (
    <StorefrontLayout>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="label-red mb-2">Secure checkout</p>
        <h1 className="font-display text-5xl tracking-widest mb-8">Checkout</h1>
        <CheckoutForm eTransfer={checkoutProvider() === "off"} provinces={tax.filter((t) => t.ships).map((t) => ({ code: t.province, name: t.name }))} />
      </div>
    </StorefrontLayout>
  );
}
