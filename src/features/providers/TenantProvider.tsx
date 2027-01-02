"use client";

import { createContext, useContext } from "react";
import { applyPricing, type PricingSettings } from "@/lib/pricing/matrices";
import type { TenantContext } from "@/types/database";
import type { Promo } from "@/lib/promo";

const TenantCtx = createContext<TenantContext | null>(null);
const PromoCtx = createContext<Promo | null>(null);
const GiftCtx = createContext(false);

/** The storefront of this request, and the price tables from settings: the editor and the quote form compute with the
 *  same numbers the server charges. */
export function TenantProvider({ tenant, pricing, promo = null, gifts = false, children }: { tenant: TenantContext; pricing?: PricingSettings | null; promo?: Promo | null; gifts?: boolean; children: React.ReactNode }) {
  applyPricing(pricing);
  return <TenantCtx.Provider value={tenant}><PromoCtx.Provider value={promo}><GiftCtx.Provider value={gifts}>{children}</GiftCtx.Provider></PromoCtx.Provider></TenantCtx.Provider>;
}

export function useTenant(): TenantContext {
  const ctx = useContext(TenantCtx);
  if (!ctx) throw new Error("useTenant must be used inside TenantProvider");
  return ctx;
}

/** The promo of today, on our own site only (a print shop's store has its own prices). */
export const usePromo = () => useContext(PromoCtx);
/** Gift cards are sold here, or were: one can pay an order (0244). */
export const useGifts = () => useContext(GiftCtx);
