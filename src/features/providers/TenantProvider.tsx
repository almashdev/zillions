"use client";

import { createContext, useContext } from "react";
import { applyPricing, type PricingSettings } from "@/lib/pricing/matrices";
import type { TenantContext } from "@/types/database";

const TenantCtx = createContext<TenantContext | null>(null);

/** The storefront of this request, and the price tables from settings: the editor and the quote form compute with the
 *  same numbers the server charges. */
export function TenantProvider({ tenant, pricing, children }: { tenant: TenantContext; pricing?: PricingSettings | null; children: React.ReactNode }) {
  applyPricing(pricing);
  return <TenantCtx.Provider value={tenant}>{children}</TenantCtx.Provider>;
}

export function useTenant(): TenantContext {
  const ctx = useContext(TenantCtx);
  if (!ctx) throw new Error("useTenant must be used inside TenantProvider");
  return ctx;
}
