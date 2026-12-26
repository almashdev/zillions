import { cad } from "./OrderSummary";

// The words about money on a staff order page, the same on the site and in the app.
export const PAY_WORDS = "Card payments and card refunds show here by themselves. Finance and Admin record an e-Transfer when the bank shows it.";
const WHY: Record<string, string> = { double: "the order was already paid", cancelled: "the order was cancelled", amount: "the amount does not match the order" };
/** Above "Record a refund sent": said when no lower price waits for its refund, because such a refund is never owed again. */
export const refundWarning = (o: { status: string; credit_cents: number }): string | null => o.credit_cents > 0 || ["cancelled", "refunded"].includes(o.status) ? null
  : "No refund waits for a lower price on this order. A refund you record now is a gift: the customer does not owe it again. Did you send it for a lower price that was taken back since? Ask Sales to take the money off again first, then record it.";
/** A card payment that is not the order's money (zil.extra_payments). */
export const extraWords = (x: { ref: string; amount_cents: number; returned_cents: number; reason: string }): string =>
  `${cad(x.amount_cents)} more arrived by card and ${WHY[x.reason] ?? "it is not this order's"} (payment ${x.ref}). ${x.returned_cents >= x.amount_cents ? "It was given back." : "Give it back in the card account; this changes by itself."}`;
