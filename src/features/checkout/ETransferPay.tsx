import { eTransferSteps } from "@almash/kit/payments";
import { call } from "@/server/db";
import type { Invoice } from "@/lib/invoice";

// Cards off (the card processor seam, kit payments/provider.ts): an unpaid order shows how to pay by Interac
// e-Transfer instead of a card: the e-Transfer email of the invoice settings, the order number as the message and the
// exact balance. Finance records it when it arrives and the order moves on; the customer is emailed. A partner store's
// order has no e-Transfer email of ours, so it shows the store's contact instead.
export async function ETransferPay({ token }: { token: string }) {
  const inv = await call<Invoice | null>("order_invoice_by_token", token).catch(() => null);
  if (!inv || inv.balance_cents <= 0) return null;
  const s = eTransferSteps({ email: inv.etransfer_email ?? "", reference: inv.number, amountCents: inv.balance_cents });
  const contact = inv.contact ?? "";
  return (
    <section className="mb-8 border-2 border-brand-black p-5" data-testid="etransfer" aria-labelledby="etransfer-h">
      <h2 id="etransfer-h" className="font-display text-2xl tracking-widest mb-2">Pay by Interac e-Transfer</h2>
      <p className="font-body mb-3">Card payments are paused for a short while. Your order is saved and starts as soon as the payment arrives.</p>
      {s ? <ol className="font-body list-decimal pl-5 space-y-1">{s.steps.map((x) => <li key={x}>{x}</li>)}</ol>
        : <p className="font-body">Write to {contact ? <a href={`mailto:${contact}`} className="underline hover:text-brand-red">{contact}</a> : "us"} with order {inv.number} and we will send you a way to pay. Nothing has been charged.</p>}
    </section>
  );
}
