import { cad } from "@/features/orders/OrderSummary";

/** A payout that did not go, with the ways out an Admin has (app.payout_out, migration 0112): the portal and the app say the same.
 *  A sent one was not approved in Airwallex, and can still be until it is cancelled there; a tried one may be there without an
 *  answer kept here, so its cancel asks for a look first. The database checks each of these again. */
export interface StuckPayout { id: string; shop: string | null; reference: string; amount_cents: number; error: string | null; status: string; request_id: string | null; transfer_id: string | null; hand: boolean }
const STATE: Record<string, string> = { failed: "Failed", held: "On hold", pending: "Not sent", sent: "Not approved in Airwallex" };

export function stuck(f: StuckPayout) {
  const gone = f.status === "sent" ? `I cancelled transfer ${f.transfer_id} in Airwallex` : null;
  return {
    why: `${STATE[f.status] ?? f.status}${f.error ? `: ${f.error}` : ""}`,
    ids: [f.request_id && `Request id ${f.request_id}`, f.transfer_id && `Transfer ${f.transfer_id}`].filter(Boolean).join(", "),
    release: f.status === "pending" ? null : { tick: gone, ask: `Release ${cad(f.amount_cents)} for ${f.reference}?` },
    cancel: { tick: gone ?? (f.request_id ? "I looked in Airwallex and there is no transfer" : null), ask: `Cancel ${cad(f.amount_cents)} for ${f.reference}? The shop is not paid.` }
  };
}
export const paidAsk = (p: { amount_cents: number; reference: string }) => `Did you send ${cad(p.amount_cents)} by e-Transfer for ${p.reference}?`;
