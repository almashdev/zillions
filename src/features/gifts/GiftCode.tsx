"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { post } from "@/features/orders/order-call";

/** Type a gift card code: pay what an order owes with it, or (without an order) see what is on it. */
export function GiftCode({ token }: { /** the order's link token */ token?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const r = await post(token ? "/api/order/gift" : "/api/gift-cards/balance", token ? { token, code } : { code });
    setBusy(false); setMsg({ ok: r.ok, text: r.message ?? "That did not go through. Try again." });
    if (r.ok && token) { setCode(""); router.refresh(); }
  }
  return (
    <form noValidate onSubmit={(e) => void send(e)} className="font-body" data-testid={token ? "gift-pay" : "gift-balance"}>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm basis-72 grow max-w-md">Gift card code<input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={30} placeholder="ABCD-EFGH-JKMN-PQRS" className="mt-1 w-full h-12 px-3 border border-brand-grey-dark bg-white text-base" /></label>
        <button data-bm="sm" disabled={busy} title={busy ? "One moment: this is still working." : undefined} className="h-12 px-5 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red disabled:opacity-60">{busy ? "Checking" : token ? "Pay with the card" : "See what is left"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 text-sm ${msg.ok ? "text-green-800" : "text-brand-red"}`}>{msg.text}</p>}
    </form>
  );
}
