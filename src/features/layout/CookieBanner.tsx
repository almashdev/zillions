"use client";
import "@almash/kit/ui/cookie-bar.css";
import { CookieBar } from "@almash/kit/ui/cookie-bar";

// The cookie notice is the kit's one compact bar (REQ-096). The choice is kept in this browser. The notice is for
// visitors: staff work in the portals, where a bar over the foot of the screen covered the send and save buttons.
export const COOKIE_KEY = "cookie_consent";
const read = () => { try { return localStorage.getItem(COOKIE_KEY); } catch { return null; } };

export function CookieBanner() {
  return <CookieBar text="We use cookies to keep you signed in, save your cart and remember your preferences."
    decided={() => read() !== null}
    onChoice={(c) => { try { localStorage.setItem(COOKIE_KEY, c === "all" ? "accepted" : "essential"); } catch { /* storage is off */ } window.dispatchEvent(new Event("almash:consent")); }}
    privacyHref="/privacy" hideOn={/^\/(staff|admin)(\/|$)/} />;
}
