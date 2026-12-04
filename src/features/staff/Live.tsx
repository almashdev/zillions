"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/** Live lists without a reload: asks the versions of the topics every 2 seconds (slower when the tab is hidden) and
 *  refreshes the page data only when a topic this screen shows has moved, and never while the error panel is shown
 *  (reference platform ddfd7354: a failing page must not be sent back to a busy server every beat). */
export function Live({ topics }: { topics: string[] }) {
  const router = useRouter();
  const seen = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const beat = async () => {
      if (stop) return;
      if (!document.hidden) {
        try {
          const r = await fetch("/api/live", { cache: "no-store" });
          if (r.ok) {
            const v = (await r.json()) as Record<string, number>;
            if (seen.current && !document.querySelector('[data-testid="error-panel"]') && topics.some((t) => (v[t] ?? 0) !== (seen.current![t] ?? 0))) router.refresh();
            seen.current = v;
          }
        } catch { /* try again on the next beat */ }
      }
      timer = setTimeout(beat, document.hidden ? 15000 : 2000);
    };
    void beat();
    return () => { stop = true; clearTimeout(timer); };
  }, [router, topics]);
  return null;
}
