"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { payWithAirwallex } from "@almash/kit/payments/airwallex-browser";

// The card form (REQ-064, cards on Airwallex): Airwallex's own secure window (card, Apple Pay and Google Pay), opened
// when the customer presses Pay. Card numbers never reach this site. After the payment is confirmed the server reads it
// from Airwallex again and settles what was paid (`settle`: an order, or a pay link).
export function AirwallexCard({ checkoutToken, token, total, settle }: { checkoutToken: string; token: string; total: string; settle: (token: string) => Promise<{ ok: boolean; message?: string }> }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  async function pay() {
    setBusy(true); setMsg("");
    const r = await payWithAirwallex(session.current, { brand: "Zillions", color: "#cc0000" }).catch(() => ({ ok: false, error: "The payment window did not load. Check your connection and try again." }));
    if (!r.ok) { setBusy(false); setMsg(r.error ?? "The card was not accepted. Try another card."); return; }
    const done = await settle(token);
    setBusy(false);
    if (done.ok) router.refresh(); else setMsg(done.message ?? "The payment could not be confirmed.");
  }
  return (
    <section className="mb-8 border-2 border-brand-black p-5" data-testid="airwallex-card" aria-labelledby="card-h" translate="no">
      <h2 id="card-h" className="font-display text-2xl tracking-widest mb-2">Pay by card</h2>
      <p className="font-body mb-4 text-sm text-brand-black/70">Your card details open in our payment partner&apos;s secure window when you press the button. Apple Pay and Google Pay work too.</p>
      <p className="font-body mb-3 text-sm text-brand-red" role="alert" hidden={!msg}>{msg}</p>
      <button data-bm="primary" type="button" disabled={busy} aria-busy={busy} title={busy ? "Waiting for the payment window" : undefined} onClick={() => void pay()}
        className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors duration-200 disabled:opacity-60">
        {busy ? "Paying" : `Pay ${total}`}
      </button>
    </section>
  );
}
