"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** First-party page view beacon: the path, the referrer's host and campaign tags go to /api/track. No cookies, no
 *  third-party script; the visitor key is made on the server from a salted daily hash. */
export function track(kind: string, path?: string) {
  try {
    const q = new URLSearchParams(window.location.search);
    const body = JSON.stringify({ kind, path: path ?? window.location.pathname, referrer: document.referrer, utm: { source: q.get("utm_source"), medium: q.get("utm_medium"), campaign: q.get("utm_campaign") } });
    if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) void fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  } catch { /* tracking never breaks a page */ }
}

export function Beacon() {
  const pathname = usePathname();
  useEffect(() => {
    track(pathname === "/cart" ? "cart" : pathname === "/quote" ? "quote" : "view", pathname);
    try { sessionStorage.setItem("zil-views", String(Number(sessionStorage.getItem("zil-views") ?? 0) + 1)); } catch { /* storage off */ }
  }, [pathname]);
  return null;
}
