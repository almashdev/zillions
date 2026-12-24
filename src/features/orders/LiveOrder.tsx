"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Keeps an open order page current: reads it again every minute while the page is on screen, and when the buyer comes
 *  back to it (from the bank app, for one). */
export function LiveOrder() {
  const router = useRouter();
  useEffect(() => {
    const again = () => { if (document.visibilityState === "visible" && navigator.onLine) router.refresh(); };
    const t = setInterval(again, 60_000);
    document.addEventListener("visibilitychange", again);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", again); };
  }, [router]);
  return null;
}
