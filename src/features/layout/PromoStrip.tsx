"use client";

import { usePathname } from "next/navigation";
import { usePromo } from "@/features/providers/TenantProvider";
import { promoWords } from "@/lib/promo";

/** One line under the header while a promo runs. Checkout has its own button for the code. */
export function PromoStrip() {
  const promo = usePromo(), path = usePathname();
  if (!promo || path === "/checkout") return null;
  return (
    <aside aria-label="Offer" data-testid="promo" className="bg-brand-red text-white font-body text-sm text-center px-4 py-2.5">
      {promoWords(promo)} <span className="inline-block">Code <strong>{promo.code}</strong> at checkout.</span>
    </aside>
  );
}
