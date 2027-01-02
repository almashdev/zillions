"use client";
import { useEffect, useState } from "react";
import { VIEW_ONLY, VIEW_STOP } from "@/lib/view-as";

// On every page while an Admin views a customer's account. Every change is refused by the proxy and by the database;
// here a pressed form says so at once instead of failing (what was typed stays).
export function ViewBanner({ who, until }: { who: string | null; until: string | null }) {
  const [pressed, setPressed] = useState(0);
  useEffect(() => {
    const stop = (e: SubmitEvent) => {
      const f = e.target as HTMLFormElement;
      if (f.matches("[data-view-stop]") || (f.getAttribute("method") ?? "").toLowerCase() === "get") return;
      e.preventDefault(); e.stopImmediatePropagation();
      setPressed((n) => n + 1);
    };
    window.addEventListener("submit", stop, true);
    return () => window.removeEventListener("submit", stop, true);
  }, []);
  return (
    <div role="region" aria-label="Viewing an account" data-testid="view-banner" className="sticky top-0 z-[90] bg-brand-black text-white border-b-4 border-brand-red font-body text-sm">
      <div className="max-w-6xl mx-auto px-4 py-1 flex items-center justify-between gap-3">
        <p className="min-w-0 break-words" aria-live="polite">{pressed > 0 && who ? <strong key={pressed}>{VIEW_ONLY}</strong> : who ? <>Viewing as <strong>{who}</strong>, read only{until ? `, until ${until}` : ""}</> : "This view has ended."}</p>
        <form method="post" action={VIEW_STOP} data-view-stop className="shrink-0"><button className="underline min-h-11 px-2 whitespace-nowrap">{who ? "Stop viewing" : "Close"}</button></form>
      </div>
    </div>
  );
}
