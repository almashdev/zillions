import Link from "next/link";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Card disputes" };
interface Row { id: string; status: string; amount_cents: number; reason: string | null; evidence_due_at: string | null; updated_at: string; order_number: string | null; order_id: string | null }
const LABEL: Record<string, string> = { needs_response: "Answer needed", warning_needs_response: "Answer needed", challenged: "With the card provider", under_review: "With the card provider", warning_under_review: "With the card provider", won: "Won", lost: "Lost", warning_closed: "Closed" };

// Card disputes (chargebacks) from the payment provider, newest first. Each has its kit: the order, the approved proof,
// the quality check, the tracking and every email sent, as one PDF to send to the card provider before the due date.
export default async function Disputes() {
  const staff = await needStaff();
  const v = await read<{ rows: Row[] }>(staff, "staff_read", "disputes");
  if (!v) return <PageHead title="Card disputes" purpose="This page is for Finance, Support and Admin." />;
  return (
    <>
      <PageHead title="Card disputes" purpose="Send the kit to the card provider before the answer is due." />
      <Listed id="disputes" order="newest" filters={["Status", "Reason"]}><div role="region" aria-label="Disputes" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="disputes">
          <caption className="sr-only">Card disputes, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Order</th><th scope="col" className="p-3 text-right">Amount</th><th scope="col" className="p-3">Reason</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Answer due</th><th scope="col" className="p-3">Kit</th></tr></thead>
          <tbody>
            {v.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No card dispute. Good news.</td></tr>}
            {v.rows.map((d) => (
              <tr key={d.id} className="border-t border-brand-grey-dark align-top">
                <th data-l="Order" scope="row" className="p-3 text-left">{d.order_id ? <Link href={`/staff/orders/${d.order_id}`} className="underline">{d.order_number}</Link> : "Not matched to an order"}</th>
                <td data-l="Amount" className="p-3 text-right">{cad(d.amount_cents)}</td>
                <td data-l="Reason" className="p-3">{(d.reason ?? "").replace(/_/g, " ").toLowerCase().replace(/^./, (x) => x.toUpperCase())}</td>
                <td data-l="Status" className="p-3"><Badge s={d.status.includes("needs_response") ? "error" : d.status === "won" ? "ok" : "queued"}>{LABEL[d.status] ?? d.status.replace(/_/g, " ")}</Badge></td>
                <td data-l="Answer due" className="p-3">{when(d.evidence_due_at)}</td>
                <td data-l="Kit" className="p-3"><a href={`/staff/disputes/${encodeURIComponent(d.id)}/kit`} className="underline hover:text-brand-red inline-flex items-center min-h-11">Dispute kit (PDF)</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
