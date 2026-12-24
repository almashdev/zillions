import Link from "next/link";
import { Badge, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad, STATUS_LABEL } from "@/features/orders/OrderSummary";

export const metadata = { title: "Orders" };
interface Row { id: string; number: string; status: string; customer_name: string; total_cents: number; created_at: string; paid_at: string | null; speed_tier: string; pieces: number; expected_to: string | null }
const FILTERS = ["", "paid", "in_production", "shipped", "delivered", "new", "cancelled", "refunded"];

// Newest first, live: a paid order appears here within two seconds without a reload.
export default async function StaffOrders({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await needStaff();
  const status = FILTERS.includes((await searchParams).status ?? "") ? ((await searchParams).status ?? "") : "";
  const r = (await read<{ rows: Row[] }>(staff, "staff_read", "orders", { status }))!;
  return (
    <>
      <Live topics={["orders"]} />
      <PageHead title="Orders" purpose="Every order, newest first. Production moves an order along; card payments show by themselves and Finance records an e-Transfer." />
      <nav aria-label="Order status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map((f) => <Link key={f} href={f ? `/staff/orders?status=${f}` : "/staff/orders"} aria-current={f === status ? "page" : undefined} className={`px-3 py-2 border ${f === status ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{f ? STATUS_LABEL[f] : "All paid"}</Link>)}
      </nav>
      <div role="region" aria-label="Orders" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="orders">
          <caption className="sr-only">Orders, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Order</th><th scope="col" className="p-3">Customer</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3 text-right">Pieces</th><th scope="col" className="p-3 text-right">Total</th><th scope="col" className="p-3">Placed</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No orders here yet.</td></tr>}
            {r.rows.map((o) => (
              <tr key={o.id} className="border-t border-brand-grey-dark">
                <th scope="row" className="p-3 text-left"><Link href={`/staff/orders/${o.id}`} className="underline underline-offset-2 font-semibold" data-guide="order-open">{o.number}</Link>{o.speed_tier === "rush" && <span className="ml-2 text-brand-red font-subheading text-xs uppercase">Rush</span>}</th>
                <td className="p-3">{o.customer_name}</td><td className="p-3"><Badge s={o.status}>{STATUS_LABEL[o.status]}</Badge></td><td className="p-3 text-right">{o.pieces}</td><td className="p-3 text-right">{cad(o.total_cents)}</td><td className="p-3">{when(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
