import { cad } from "./OrderSummary";

// The words about money on a staff order page, the same on the site and in the app.
export const PAY_WORDS = "Card payments and card refunds show here by themselves. Finance and Admin record an e-Transfer when the bank shows it.";
const WHY: Record<string, string> = { double: "the order was already paid", cancelled: "the order was cancelled", amount: "the amount does not match the order" };
/** A card payment that is not the order's money (zil.extra_payments). */
export const extraWords = (x: { ref: string; amount_cents: number; returned_cents: number; reason: string }): string =>
  `${cad(x.amount_cents)} more arrived by card and ${WHY[x.reason] ?? "it is not this order's"} (payment ${x.ref}). ${x.returned_cents >= x.amount_cents ? "It was given back." : "Give it back in the card account; this changes by itself."}`;
