"use client";

import { Header } from "./Header";
import { Footer } from "./Footer";
import { Beacon } from "@/features/track/Beacon";
import { GamePopup } from "@/features/games/GamePopup";
import { useTenant } from "@/features/providers/TenantProvider";

export function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const tenant = useTenant();

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <main className="flex-1">{children}</main>
      <Footer tenant={tenant} />
      <Beacon />
      {tenant.is_platform && <GamePopup />}
    </div>
  );
}
