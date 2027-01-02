"use client";
import { useEffect, useState } from "react";
import { recoverInBrowser } from "@almash/kit/client-error";
import { VIEW_ONLY } from "@/lib/view-as";

// A page that failed: a page of an older deploy or a busy server reloads once by itself (the reference platform's Release 46); any other
// failure offers Try again.
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const viewing = error.message === VIEW_ONLY;   // an Admin pressed something while viewing a customer's account
  const [reloading] = useState(() => !viewing && recoverInBrowser(error));
  // a crash that is not a stale page is kept in site errors (0064), one To do per error; the path never has a query string
  useEffect(() => {
    if (reloading || viewing) return;
    const body = JSON.stringify({ path: window.location.pathname, message: error.message, stack: error.stack?.slice(0, 4000), digest: error.digest });
    try { navigator.sendBeacon("/api/client-error", new Blob([body], { type: "application/json" })); } catch { /* never in the visitor's way */ }
  }, [error, reloading, viewing]);
  return (
    <main data-testid="error-panel" className="max-w-xl mx-auto px-4 py-20 text-center">
      <h1 className="font-display text-5xl tracking-widest">{reloading ? "Loading the latest version" : viewing ? "Nothing was changed" : "This page did not load"}</h1>
      <p className="font-body mt-4">{reloading ? "One moment, the page reloads by itself." : viewing ? VIEW_ONLY : "This is our problem, not yours. Nothing you typed was lost on other pages. Try again, and if it keeps happening, email us."}</p>
      {reloading ? null : <button data-bm="primary" type="button" onClick={reset} className="mt-6 bg-brand-red text-white font-subheading uppercase tracking-widest px-6 py-3">{viewing ? "Back to the page" : "Try again"}</button>}
    </main>
  );
}
