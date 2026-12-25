"use client";
import { useRouter } from "next/navigation";
import { useAirwallexCard } from "@almash/kit/payments/airwallex-card";

// The card form (REQ-064, cards on Airwallex): Airwallex's own secure window (card, Apple Pay and Google Pay), opened
// when the customer presses Pay. Card numbers never reach this site. After the payment is confirmed the server reads it
// from Airwallex again and settles what was paid (`settle`: an order, or a pay link). `trouble` tells the server that the window did not open.
export function AirwallexCard({ checkoutToken, token, total, settle, trouble }: { checkoutToken: string; token: string; total: string; settle: (token: string) => Promise<{ ok: boolean; message?: string }>; trouble: (token: string, what: string) => Promise<void> }) {
  const router = useRouter();
  // an old page or a card window that stays empty says so, with one button that loads the form again; staff hear of it once
  const card = useAirwallexCard({ token: checkoutToken, look: { brand: "Zillions", color: "#cc0000", onTrouble: (what) => trouble(token, what) },
    settle: () => settle(token), onPaid: () => router.refresh(), pay: `Pay ${total}`, paying: "Paying" });
  return (
    <section className="mb-8 border-2 border-brand-black p-5" data-testid="airwallex-card" aria-labelledby="card-h" translate="no">
      <h2 id="card-h" className="font-display text-2xl tracking-widest mb-2">Pay by card</h2>
      <p className="font-body mb-4 text-sm text-brand-black/70">Your card details open in our payment partner&apos;s secure window when you press the button. Apple Pay and Google Pay work too.</p>
      <p className="font-body mb-3 text-sm text-brand-red" role="alert" hidden={!card.message}>{card.message}</p>
      <button data-bm="primary" type="button" disabled={card.busy} aria-busy={card.busy} title={card.busy ? "Waiting for the payment window" : undefined} onClick={card.press}
        className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors duration-200 disabled:opacity-60">
        {card.label}
      </button>
    </section>
  );
}
