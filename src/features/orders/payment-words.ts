import { cad } from "./OrderSummary";

// The words about money on a staff order page, the same on the site and in the app.
export const PAY_WORDS = "Card payments and card refunds show here by themselves. An e-Transfer comes from its bank email, or Finance and Admin record it.";
const WHY: Record<string, string> = { double: "the order was already paid", cancelled: "the order was cancelled", amount: "it is more than the order owes, or another amount" };
/** Above "Record a refund sent": said when no lower price waits for its refund, because such a refund is never owed again. */
export const refundWarning = (o: { status: string; credit_cents: number }): string | null => o.credit_cents > 0 || ["cancelled", "refunded"].includes(o.status) ? null
  : "No refund waits for a lower price on this order. A refund you record now is a gift: the customer does not owe it again. Did you send it for a lower price that was taken back since? Ask Sales to take the money off again first, then record it.";
/** Money that is not the order's (zil.extra_payments): a card payment closes by itself, an e-Transfer is recorded by Finance. */
export interface ExtraPayment { id: string; method: "card" | "etransfer"; ref: string; amount_cents: number; returned_cents: number; /** of it, put on another order */ credited_cents?: number; reason: string; at: string; /** why it never arrived */ mistake?: string | null }
export const extraLeft = (x: ExtraPayment): number => x.amount_cents - x.returned_cents;
/** It can still turn out that it never arrived: nothing of it was sent back. What was credited comes off the other order. */
export const extraUndo = (x: ExtraPayment): boolean => x.method === "etransfer" && !x.mistake && x.returned_cents === (x.credited_cents ?? 0);
export const EXTRA = { over: "More came in than the order owes", overTick: "It is more than the order owes: put the rest aside and make a To do to give it back", again: "Another e-Transfer came in for this order",
  againTick: "It is another e-Transfer, not one in the list above", sent: "I sent it and it left the bank account", back: "Record what went back", credit: "Credit it to another order", mistake: "It never arrived, or was typed by mistake", mistakeWhy: "What happened (staff read it)", mistakeAsk: "Did this money never arrive? It comes off the list and out of the books. What was credited to another order comes off that order, which owes it again. The customer gets an email. This order stays as it is." };
/** What gift cards paid goes back to them, never out by e-Transfer. */
export const GIFT_BACK = { label: "Give back to the gift card", ask: "Give this money back to the gift card? The customer gets an email and the same code works again.", amount: (cents: number) => `Amount to give back ($), at most ${cad(cents)}`, what: (cents: number) => `A gift card paid ${cad(cents)} of this order. That part goes back to the card, not by e-Transfer.` };
export const extraWords = (x: ExtraPayment): string => x.mistake ? `${cad(x.amount_cents)} more never arrived (reference ${x.ref}): ${x.mistake}`
  : x.method === "etransfer"
  ? `${cad(x.amount_cents)} more arrived by e-Transfer and ${WHY[x.reason] ?? "it is not this order's"} (reference ${x.ref}). ${extraLeft(x) <= 0 ? "Nothing of it is left here." : `${cad(extraLeft(x))} waits to go back or to be credited.`}`
  : `${cad(x.amount_cents)} more arrived by card and ${WHY[x.reason] ?? "it is not this order's"} (payment ${x.ref}). ${x.returned_cents >= x.amount_cents ? "It was given back." : "Give it back in the card account; this changes by itself."}`;

export interface StaffPayment { id: string; kind: string; amount_cents: number; method: string; at: string; reference: string | null; /** the order whose extra money this is: it is not put right here */ credit_from?: string | null; back_at: string | null; back_why: string | null; back_by: string | null }
/** A payment was taken back, so an order that says paid waits. */
export const HELD_WORDS = "A payment was taken back. The order goes on by itself when the rest is in.";
export const payWhat = (p: StaffPayment): string => `${p.kind === "refund" ? "Refund" : "Payment"}, ${p.method === "etransfer" ? "e-Transfer" : p.method === "gift_card" ? "gift card" : p.method}${p.reference ? ` ${p.reference}` : ""}`;
export const backWords = (p: StaffPayment, at: string): string => `Taken back ${at}${p.back_by ? ` by ${p.back_by}` : ""}: ${p.back_why ?? ""}`;
/** The e-Transfers Finance can put right: on the order now. A cancelled order lets go of one that was never its own. */
export const fixable = (o: { status: string; payments: StaffPayment[] }): StaffPayment[] => o.status === "refunded" ? [] : o.payments.filter((p) => p.kind === "payment" && p.method === "etransfer" && !p.credit_from);
/** One e-Transfer in the list to put right: with what came above the order, because it is taken back or changed as one. */
export const fixWords = (p: StaffPayment, extras: ExtraPayment[]): string => {
  const above = extras.find((x) => x.method === "etransfer" && !x.mistake && x.returned_cents === 0 && x.ref === p.reference)?.amount_cents ?? 0;
  return `${cad(p.amount_cents + above)}, ${p.reference ?? "no reference"}${above ? ` (${cad(p.amount_cents)} on this order, ${cad(above)} above it)` : ""}`;
};
