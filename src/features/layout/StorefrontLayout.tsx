"use client";

import { Header } from "./Header";
import { Footer } from "./Footer";
import { PromoStrip } from "./PromoStrip";
import { Beacon } from "@/features/track/Beacon";
import { GamePopup } from "@/features/games/GamePopup";
import { usePathname } from "next/navigation";
import "@almash/kit/chat/chat.css";
import "@almash/kit/ui/float.css";
import { ChatWidget } from "@almash/kit/chat/widget";
import { chatLines } from "./chat-lines";
import { useGifts, useTenant } from "@/features/providers/TenantProvider";

export function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const tenant = useTenant();
  const path = usePathname(), gifts = useGifts();

  return (
    <div className="min-h-screen flex flex-col">
      <Header />
      <PromoStrip />
      <main className="flex-1">{children}</main>
      <Footer tenant={tenant} gifts={gifts} />
      <Beacon />
      {tenant.is_platform && <GamePopup />}
      {tenant.is_platform && <ChatWidget brand="Zillions" page={path} nudges={chatLines} />}
    </div>
  );
}
