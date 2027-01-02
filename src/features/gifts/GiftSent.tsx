"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/features/orders/order-call";

/** The buyer's own word that the e-Transfer left. It tells Finance to look; it pays nothing. */
export function GiftSent({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState<string | null>(null);
  async function go() {
    setBusy(true); setMsg(null);
    const r = await post("/api/gift-cards/said", { token });
    setBusy(false);
    if (r.ok) router.refresh(); else setMsg(r.message ?? "That did not go through. Try again.");
  }
  return (<>
    <button type="button" data-bm="primary" disabled={busy} title={busy ? "One moment: this is still working." : undefined} onClick={() => void go()} className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark disabled:opacity-60">{busy ? "Saving" : "I sent the e-Transfer"}</button>
    {msg && <p role="alert" className="mt-3 text-sm text-brand-red">{msg}</p>}
  </>);
}
