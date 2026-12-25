"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** First-party page view beacon: the path, the referrer's host and campaign tags go to /api/track. No cookies, no
 *  third-party script; the visitor key is made on the server from a salted daily hash. */
let sid = "";   // one visit of this tab, for the staff's Live map: kept in memory only
export function track(kind: string, path?: string, page = false) {
  try {
    const q = new URLSearchParams(window.location.search);
    const body = JSON.stringify({ kind, page, sid: (sid ||= crypto.randomUUID()), path: path ?? window.location.pathname, referrer: document.referrer, utm: { source: q.get("utm_source"), medium: q.get("utm_medium"), campaign: q.get("utm_campaign") } });
    if (!navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) void fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true });
  } catch { /* tracking never breaks a page */ }
}

export function Beacon() {
  const pathname = usePathname();
  useEffect(() => {
    track(pathname === "/cart" ? "cart" : pathname === "/quote" ? "quote" : "view", pathname, true);
    try { sessionStorage.setItem("zil-views", String(Number(sessionStorage.getItem("zil-views") ?? 0) + 1)); } catch { /* storage off */ }
  }, [pathname]);
  // still here: every 45 seconds while the page is on screen, and a goodbye when it closes
  useEffect(() => {
    const beat = () => { if (document.visibilityState === "visible") track("beat"); }, bye = () => track("end"), back = (e: PageTransitionEvent) => { if (e.persisted) track("beat"); };
    const t = setInterval(beat, 45_000);
    document.addEventListener("visibilitychange", beat); addEventListener("pagehide", bye); addEventListener("pageshow", back);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", beat); removeEventListener("pagehide", bye); removeEventListener("pageshow", back); };
  }, []);
  return null;
}
