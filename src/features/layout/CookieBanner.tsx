"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "cookie_consent";

// The notice is for visitors. Staff work in the portals, where a bar fixed over the foot of the screen covered the
// send and save buttons on a phone.
const PORTAL = /^\/(staff|admin)(\/|$)/;

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const portal = PORTAL.test(usePathname() ?? "");
  const bar = useRef<HTMLDivElement>(null);

  // While the bar shows, the page gets room for it at the foot, so the last buttons of a page (Approve and pay, Send)
  // can always scroll up above it instead of sitting underneath.
  useEffect(() => {
    const el = bar.current;
    if (!visible || portal || !el) return;
    const fit = () => { document.body.style.paddingBottom = `${el.offsetHeight}px`; };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => { ro.disconnect(); document.body.style.paddingBottom = ""; };
  }, [visible, portal]);

  useEffect(() => {
    try {
      if (!localStorage.getItem(STORAGE_KEY)) {
        setVisible(true);
      }
    } catch {
      // localStorage unavailable
    }
  }, []);

  const accept = () => {
    try {
      localStorage.setItem(STORAGE_KEY, "accepted");
    } catch {
      // ignore
    }
    setVisible(false);
  };

  if (!visible || portal) return null;

  return (
    <div ref={bar} role="region" aria-label="Cookie notice" className="fixed bottom-0 left-0 right-0 z-50 bg-brand-black border-t border-white/10 px-4 py-4">
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <p className="font-body text-sm text-white/70 flex-1">
          We use cookies to keep you signed in, save your cart, and remember your preferences.
          By continuing to use this site, you agree to our use of cookies.
        </p>
        <button data-bm="sm"
          onClick={accept}
          className="shrink-0 px-6 py-2.5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red-dark transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
