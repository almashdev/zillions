"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "cookie_consent";

// The notice is for visitors. Staff work in the portals, where a bar fixed over the foot of the screen covered the
// send and save buttons on a phone.
const PORTAL = /^\/(staff|admin)(\/|$)/;

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const portal = PORTAL.test(usePathname() ?? "");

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
    <div role="region" aria-label="Cookie notice" className="fixed bottom-0 left-0 right-0 z-50 bg-brand-black border-t border-white/10 px-4 py-4">
      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center gap-4">
        <p className="font-body text-sm text-white/70 flex-1">
          We use cookies to keep you signed in, save your cart, and remember your preferences.
          By continuing to use this site, you agree to our use of cookies.
        </p>
        <button
          onClick={accept}
          className="shrink-0 px-6 py-2.5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-brand-red-dark transition-colors"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
