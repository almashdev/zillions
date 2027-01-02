import { Badge, Card, PageHead } from "@/features/staff/kit";
import { count } from "@/lib/count";
import { cad } from "@/features/orders/OrderSummary";
import { PAYOUT_STATUS } from "@/features/shop/labels";
import { NotMember } from "@/features/shop/NotMember";
import { BankForm } from "@/features/shop/BankForm";
import { call } from "@/server/db";
import { currentShop, shopPayoutRefresh } from "@/server/fulfilment";
import { shopPayoutAction } from "@/server/shop-actions";
import { dayClock } from "@/lib/clock";

export const metadata = { title: "Payments" };
export const dynamic = "force-dynamic";

// What the shop is owed and was paid. Each shipped job is one payment, sent after the hold days to the shop's bank account
// through Airwallex once our team verified it (REQ-088), or by Interac e-Transfer to the shop's email until then. Tests keep
// the old payout account step on the test provider.
export default async function ShopPayouts({ searchParams }: { searchParams: Promise<{ back?: string; unavailable?: string; owner?: string }> }) {
  let { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const sp = await searchParams;
  if (sp.back) { await shopPayoutRefresh(home).catch(() => undefined); ({ me, home } = await currentShop()); }
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const ready = home.payout_account?.payouts_enabled;
  const manual = process.env.APP_ENV === 'production';
  const bank = me ? await call<{ holder: string; last4: string; verified: boolean } | null>("shop_bank", me.id) : null;
  return (
    <>
      <PageHead title="Payments" purpose="One payment per shipped job, sent to your bank account after the hold days." />
      {sp.unavailable && <p role="alert" className="font-body text-brand-red mb-4">Payout setup is not open right now. Try again later or write to us.</p>}
      {sp.owner && <p role="alert" className="font-body text-brand-red mb-4">Only the shop owner sets up the payout account.</p>}
      <Card title="Bank account for payouts" tone={bank ? undefined : "next"}>
        <p className="font-body mb-3" data-testid="payout-bank">{bank ? `${bank.holder}, account ending ${bank.last4}. ${bank.verified ? "Verified: payments are deposited here." : "We check it with you before payments use it. Until then they come by Interac e-Transfer to your shop email."}` : "Add the Canadian bank account your payments go to. Until it is added and checked, they come by Interac e-Transfer to your shop email after the hold days."}</p>
        {home.shop.role === "owner" ? <BankForm replace={!!bank} /> : <p className="font-body">Only the shop owner changes the bank account.</p>}
        <p className="font-body text-sm mt-3">We keep the number encrypted and show only the last four digits. A new account is checked again before it is used.</p>
      </Card>
      {!manual && <Card title="Payout account (test provider)" tone={ready ? undefined : "next"}>
        <p className="font-body mb-3">{ready ? "Ready. Payments go to your payout account." : home.payout_account ? `Almost there: ${home.payout_account.currently_due.length ? count(home.payout_account.currently_due.length, "detail") : "a few details"} still needed.` : "Not set up yet. Payments wait until it is."}</p>
        <form action={shopPayoutAction}><button data-bm="sm" className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">{ready ? "Update payout details" : "Set up payouts"}</button></form>
      </Card>}
      <div role="region" aria-label="Payments" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark mt-6">
        <table className="w-full font-body text-sm"><caption className="sr-only">Payments, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Job</th><th scope="col" className="p-3 text-right">Amount</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Date</th></tr></thead>
          <tbody>
            {home.payouts.length === 0 && <tr><td colSpan={4} className="p-6 text-center">No payments yet.</td></tr>}
            {home.payouts.map((p) => <tr key={p.reference} className="border-t border-brand-grey-dark"><th scope="row" data-l="Job" className="p-3 text-left">{p.reference}</th><td data-l="Amount" className="p-3 text-right">{cad(p.amount_cents)}</td><td data-l="Status" className="p-3"><Badge s={p.status}>{PAYOUT_STATUS[p.status] ?? p.status}</Badge></td><td data-l="Date" className="p-3">{dayClock(p.sent_at ?? p.eligible_at)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}
