"use client";
import { useEffect, useRef } from "react";

export interface Known { name: string; email: string; phone: string }
/** A signed-in customer is not asked again for a name, an email and a phone: `fill` gets them once, and keeps what somebody typed. */
export function useKnownContact(fill: (k: Known) => void) {
  const f = useRef(fill);
  useEffect(() => { f.current = fill; });
  useEffect(() => {
    const stop = new AbortController();
    fetch("/api/account/me?contact=1", { signal: stop.signal }).then((r) => r.json()).then((d: { signedIn?: boolean; name?: string | null; email?: string; phone?: string | null }) => {
      if (d.signedIn && d.email) f.current({ name: d.name ?? "", email: d.email, phone: d.phone ?? "" });
    }).catch(() => {});
    return () => stop.abort();
  }, []);
}
/** The contact fields of a form that nobody typed in yet, filled in. */
export const withKnown = <T extends Known>(now: T, k: Known): T => (now.name || now.email || now.phone ? now : { ...now, ...k });
