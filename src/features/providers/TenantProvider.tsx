"use client";

import { createContext, useContext } from "react";
import type { TenantContext } from "@/types/database";

const TenantCtx = createContext<TenantContext | null>(null);

export function TenantProvider({
  tenant,
  children,
}: {
  tenant: TenantContext;
  children: React.ReactNode;
}) {
  return <TenantCtx.Provider value={tenant}>{children}</TenantCtx.Provider>;
}

export function useTenant(): TenantContext {
  const ctx = useContext(TenantCtx);
  if (!ctx) {
    throw new Error("useTenant must be used inside TenantProvider");
  }
  return ctx;
}
