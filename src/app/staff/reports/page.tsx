import { needStaff, read } from "@/features/staff/need";
import { cad, day } from "@/features/orders/OrderSummary";
import { cap } from "@/lib/tool-answers";
import { Card, PageHead } from "@/features/staff/kit";

export const metadata = { title: "Reports" };
interface R { money: boolean; weeks: Array<{ week: string; orders: number; paid_cents: number | null }>; statuses: Array<{ status: string; orders: number }>; sources: Array<{ source: string; leads: number; won: number }> }
const th = "p-2 text-left";

// Sales by week, orders by status and leads by source. Money figures show for Finance and Admin; everyone else sees counts.
export default async function StaffReports() {
  const staff = await needStaff();
  const r = (await read<R>(staff, "staff_read", "reports"))!;
  const table = (title: string, head: string[], rows: React.ReactNode[][]) => (
    <div role="region" aria-label={title} tabIndex={0} className="overflow-x-auto"><table className="w-full font-body text-sm"><caption className="sr-only">{title}</caption>
      <thead><tr>{head.map((h, i) => <th key={i} scope="col" className={`${th} ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.length === 0 ? <tr><td colSpan={head.length} className="p-4 text-center">Nothing to show yet.</td></tr> : rows.map((row, i) => <tr key={i} className="border-t border-brand-grey-dark">{row.map((c, j) => <td key={j} className={`p-2 ${j ? "text-right" : ""}`}>{c}</td>)}</tr>)}</tbody></table></div>
  );
  return (
    <>
      <PageHead title="Reports" purpose="Paid orders by week, orders by status and where leads came from. Money totals are for Finance and Admin." />
      <Card title="Paid orders, last 8 weeks (weeks start Monday)">{table("Paid orders by week", r.money ? ["Week of", "Orders", "Paid"] : ["Week of", "Orders"], r.weeks.map((w) => r.money ? [day(w.week), w.orders, cad(w.paid_cents ?? 0)] : [day(w.week), w.orders]))}</Card>
      <Card title="Orders by status">{table("Orders by status", ["Status", "Orders"], r.statuses.map((s) => [cap(s.status.replaceAll("_", " ")), s.orders]))}</Card>
      <Card title="Leads by source, last 30 days">{table("Leads by source", ["Source", "Leads", "Won"], r.sources.map((s) => [cap(s.source.replaceAll("_", " ")), s.leads, s.won]))}</Card>
    </>
  );
}
