import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import { PAYOUT_STATUS } from "@/features/shop/labels";

export const metadata = { title: "Shop payouts" };
interface Payout { id: string; reference: string; amount_cents: number; status: string; eligible_at: string; sent_at: string | null; transfer_id: string | null; error: string | null; hold_reason: string | null; shop_name: string; shop_id: string; account_ready: boolean }

// Finance and Admin: every payout to a print shop, newest first. A payout is scheduled when a job ships and sent by the
// minute tick after the hold days, once the shop's payout account is ready. Hold one while a complaint is open.
export default async function Payouts() {
  const staff = await needStaff();
  const rows = await read<Payout[]>(staff, "staff_read", "shop_payouts");
  if (!rows) return <PageHead title="Shop payouts" purpose="This page is for Finance and Admin." />;
  return (
    <>
      <Live topics={["fulfilment"]} />
      <PageHead title="Shop payouts" purpose="Sent after the hold days. Hold one while a complaint is open." />
      <Listed id="shop-payouts" order="newest" filters={["Status", "Shop"]} by={rows.map((p) => ({ Job: p.reference, Status: PAYOUT_STATUS[p.status] ?? p.status, Shop: p.shop_name }))}><div role="region" aria-label="Payouts" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="payouts">
          <caption className="sr-only">Payouts, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Job</th><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3 text-right">Amount</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Action</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center">No payouts yet.</td></tr>}
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-brand-grey-dark align-top">
                <th data-l="Job" scope="row" className="p-3 text-left">{p.reference}</th>
                <td data-l="Shop" className="p-3"><Link href={`/staff/print-shops/${p.shop_id}`} className="underline">{p.shop_name}</Link>{!p.account_ready && <span className="block text-brand-red">Payout account not ready</span>}</td>
                <td data-l="Amount" className="p-3 text-right">{cad(p.amount_cents)}</td>
                <td data-l="Status" className="p-3"><Badge s={p.status}>{PAYOUT_STATUS[p.status] ?? p.status}</Badge><span className="block text-brand-black/70">{p.sent_at ? `Sent ${when(p.sent_at)}` : `From ${when(p.eligible_at)}`}</span>{p.error && <span className="block text-brand-red">{p.error}</span>}{p.hold_reason && <span className="block">{p.hold_reason}</span>}</td>
                <td data-l="Action" className="p-3">{["pending", "failed"].includes(p.status) && <Act action="shop_payout_hold" label="Hold" tone="plain" fields={{ id: p.id, hold: "true" }} done="On hold."><input name="reason" aria-label="Why" placeholder="Why" className="h-11 px-3 border border-brand-grey-dark" /></Act>}
                  {["held", "failed"].includes(p.status) && <Act action="shop_payout_hold" label={p.status === "failed" ? "Try again" : "Release"} tone="plain" fields={{ id: p.id, hold: "false" }} done="Scheduled." />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
