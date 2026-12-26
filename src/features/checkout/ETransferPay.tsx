import { call } from "@/server/db";
import type { Invoice } from "@/lib/invoice";
import { ETransferPanel } from "./ETransferPanel";

// Cards off (the card processor seam, kit payments/provider.ts): an unpaid order shows how to pay by Interac
// e-Transfer instead of a card: the e-Transfer email of the invoice settings, the order number as the message and the
// exact balance. Finance records it when it arrives and the order moves on; the customer is emailed. A partner store's
// order has no e-Transfer email of ours, so it shows the store's contact instead.
export async function ETransferPay({ token, sentAt, canCancel, balance = false }: { token: string; sentAt: string | null; canCancel: boolean; balance?: boolean }) {
  const inv = await call<Invoice | null>("order_pay_facts", token).catch(() => null);
  if (!inv || inv.balance_cents <= 0) return null;
  return <ETransferPanel token={token} number={inv.number} cents={inv.balance_cents} email={inv.etransfer_email} answer={inv.etransfer_answer ?? null} contact={inv.contact} partPaid={inv.paid_cents > 0} sentAt={sentAt} balance={balance} canCancel={canCancel && inv.paid_cents <= 0} />;
}
