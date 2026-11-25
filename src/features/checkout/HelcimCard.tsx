"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { payWithHelcim } from "@almash/kit/payments/helcim-browser";
import { settleOrderPayment } from "@/server/pay-actions";

// The card form (owner rule 2026-11-24: cards run on Helcim only), ported from EJAR: Helcim's card window (HelcimPay.js,
// opened when the customer presses Pay). Card numbers never reach this site. After the card is confirmed the server reads
// the payment from Helcim again and marks the order paid.
export function HelcimCard({ checkoutToken, token, total }: { checkoutToken: string; token: string; total: string }) {
  const router = useRouter();
  const session = useRef(checkoutToken);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  async function pay() {
    setBusy(true); setMsg("");
    const r = await payWithHelcim(session.current).catch(() => ({ ok: false, error: "The card window did not load. Check your connection and try again.", token: session.current }));
    session.current = r.token;
    if (!r.ok) { setBusy(false); setMsg(r.error ?? "The card was not accepted. Try another card."); return; }
    const done = await settleOrderPayment(token);
    setBusy(false);
    if (done.ok) router.refresh(); else setMsg(done.message ?? "The payment could not be confirmed.");
  }
  return (
    <section className="mb-8 border-2 border-brand-black p-5" data-testid="helcim-card" aria-labelledby="card-h" translate="no">
      <h2 id="card-h" className="font-display text-2xl tracking-widest mb-2">Pay by card</h2>
      <p className="font-body mb-4 text-sm text-brand-black/70">Your card details open in our card processor&apos;s secure window when you press the button.</p>
      <p className="font-body mb-3 text-sm text-brand-red" role="alert" hidden={!msg}>{msg}</p>
      <button type="button" disabled={busy} aria-busy={busy} title={busy ? "Waiting for the card window" : undefined} onClick={() => void pay()}
        className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors duration-200 disabled:opacity-60">
        {busy ? "Paying" : `Pay ${total}`}
      </button>
    </section>
  );
}
