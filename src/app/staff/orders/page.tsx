import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Badge, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { BulkBar, Pick } from "@/features/staff/Bulk";
import { Listed } from "@almash/kit/list/listed";
import { JOB_ISSUE } from "@/features/shop/labels";
import { cad, ORDER_FILTERS, orderLabel } from "@/features/orders/OrderSummary";

export const metadata = { title: "Orders" };
interface Row { id: string; number: string; status: string; customer_name: string; total_cents: number; paid_cents: number; created_at: string; paid_at: string | null; speed_tier: string; held?: boolean; pieces: number; expected_to: string | null }

// Newest first, live: a paid order appears here within two seconds without a reload.
const STEPS = [["proof", "Proof to send"], ["customer", "With the customer"], ["ready", "Ready to print"], ["in_production", "In production"], ["shipped", "Shipped"]] as const;
interface Card { id: string; number: string; customer_name: string; step: string; speed_tier: string; held?: boolean; expected_to: string | null; pieces: number; issue: string | null; late: boolean; changes: boolean; print_by: string | null; print_late: boolean }

export default async function StaffOrders({ searchParams }: { searchParams: Promise<{ status?: string; view?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams, board = sp.view === "board";
  const status = ORDER_FILTERS.some(([k]) => k === (sp.status ?? "")) ? (sp.status ?? "") : "";
  const chip = (href: string, label: string, on: boolean) => <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`px-3 py-2 border ${on ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{label}</Link>;
  const nav = <nav aria-label="Order status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">{chip("/staff/orders?view=board", "By step", board)}{ORDER_FILTERS.map(([f, label]) => chip(f ? `/staff/orders?status=${f}` : "/staff/orders", label, !board && f === status))}</nav>;
  const mayMove = staff.role === "admin" || staff.role === "production";
  const bulk = mayMove && <BulkBar action="orders_bulk" noun={["order", "orders"]} options={[{ label: "Into production", fields: { status: "in_production" }, ask: "Move {n} into production?" }, { label: "Delivered", fields: { status: "delivered" }, ask: "Mark {n} as delivered?" }]} />;
  if (board) {
    const { rows } = (await read<{ rows: Card[] }>(staff, "staff_read", "orders_board"))!;
    return (
      <>
        <Live topics={["orders", "fulfilment"]} />
        <PageHead title="Orders" purpose="Each order at the step it waits on. Late and rush orders come first." />
        {nav}
        <div className="zil-board" data-testid="orders-board">
          {STEPS.map(([k, t]) => { const list = rows.filter((o) => o.step === k); return (
            <section key={k} className="zil-board__col" aria-labelledby={`step-${k}`}>
              <h2 id={`step-${k}`}>{t}<span>{list.length}</span></h2>
              {list.length === 0 ? <p className="font-body text-sm text-brand-black/70">Nothing here.</p> : list.map((o) => (
                <div key={o.id} className={`zil-board__card font-body ${o.late || o.issue || o.print_late ? "is-late" : ""}`}>
                  {mayMove && (k === "ready" || k === "shipped") && <Pick id={o.id} label={`order ${o.number}`} />}<Link href={`/staff/orders/${o.id}`} className="font-semibold underline underline-offset-2">{o.number}</Link>{o.speed_tier === "rush" && <span className="ml-2 text-brand-red font-subheading text-xs uppercase">Rush</span>}
                  <span className="block">{o.customer_name}, {o.pieces ?? 0} {o.pieces === 1 ? "piece" : "pieces"}</span>
                  {o.expected_to && k !== "shipped" && <span className={`block ${o.late ? "text-brand-red font-semibold" : "text-brand-black/80"}`}>{o.late ? "Late, was due" : "Due"} {longDay(o.expected_to)}</span>}
                  {o.held && <span className="block text-brand-red font-semibold">Waits for its payment</span>}
                  {o.print_by && <span className={`block ${o.print_late ? "text-brand-red font-semibold" : "text-brand-black/80"}`}>{o.print_late ? "Printing should have started" : "Print by"} {longDay(o.print_by)}</span>}
                  {o.changes && <span className="block text-brand-red">The customer asked for changes</span>}
                  {o.issue && <span className="block text-brand-red">{JOB_ISSUE[o.issue] ?? o.issue.replace(/_/g, " ")}</span>}
                </div>
              ))}
            </section>); })}
        </div>
        {bulk}
      </>
    );
  }
  const r = (await read<{ rows: Row[] }>(staff, "staff_read", "orders", { status, limit: status === "late" || status === "unpaid" ? 200 : 100 }))!;
  return (
    <>
      <Live topics={["orders"]} />
      <PageHead title="Orders" purpose="Newest first." />
      {nav}
      <Listed id="orders" order="newest" filters={[]}><div role="region" aria-label="Orders" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="orders">
          <caption className="sr-only">Orders, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Order</th><th scope="col" className="p-3">Customer</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3 text-right">Pieces</th><th scope="col" className="p-3 text-right">Total</th><th scope="col" className="p-3">Placed</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No orders here yet.</td></tr>}
            {r.rows.map((o) => (
              <tr key={o.id} className="border-t border-brand-grey-dark">
                <th data-l="Order" scope="row" className="p-3 text-left">{mayMove && ["paid", "shipped"].includes(o.status) && <Pick id={o.id} label={`order ${o.number}`} />}<Link href={`/staff/orders/${o.id}`} className="underline underline-offset-2 font-semibold" data-guide="order-open">{o.number}</Link>{o.speed_tier === "rush" && <span className="ml-2 text-brand-red font-subheading text-xs uppercase">Rush</span>}</th>
                <td data-l="Customer" className="p-3">{o.customer_name}</td><td data-l="Status" className="p-3"><Badge s={o.held ? "new" : o.status}>{orderLabel(o)}</Badge>{status === "late" && o.expected_to && <span className="block text-brand-red">Was due {longDay(o.expected_to)}</span>}</td><td data-l="Pieces" className="p-3 text-right">{o.pieces}</td><td data-l="Total" className="p-3 text-right">{cad(o.total_cents)}{status === "unpaid" && <span className="block text-brand-red">Owing {cad(o.total_cents - o.paid_cents)}</span>}</td><td data-l="Placed" className="p-3">{when(o.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
      {bulk}
    </>
  );
}
