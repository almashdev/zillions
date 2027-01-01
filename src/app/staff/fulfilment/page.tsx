import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { JOB_ISSUE, JOB_STATUS } from "@/features/shop/labels";

export const metadata = { title: "Fulfilment" };
interface Row { id: string; number: string; status: string; issue: string | null; item: string; order_number: string; order_id: string; shop_name: string | null; provider_name: string | null; ship_due: string | null; late: boolean; created_at: string; quantity: number }
const FILTERS: Array<[string, string]> = [["", "Open"], ["issues", "Problems"], ["late", "Late"], ["unrouted", "Needs a shop"], ["blanks_ordered", "Blanks ordered"], ["printing", "Printing"], ["shipped", "Shipped"], ["delivered", "Delivered"], ["cancelled", "Cancelled"]];

// Every paid order line as a job at a print shop, newest first, live. Problems first in the tiles: each one is also a
// To-do for Production until it is cleared.
export default async function Fulfilment({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const staff = await needStaff();
  const f = (await searchParams).filter ?? "";
  const filter = FILTERS.some(([k]) => k === f) ? f : "";
  const r = (await read<{ rows: Row[]; counts: { issues: number; open: number; late: number } }>(staff, "staff_read", "fulfilment", { filter }))!;
  return (
    <>
      <Live topics={["fulfilment"]} />
      <PageHead title="Fulfilment" purpose="Each paid order line, at the print shop that makes it.">
        <Link href="/staff/print-shops" className="underline font-body text-sm">Print shops</Link>
        <Link href="/staff/blanks" className="underline font-body text-sm">Blanks providers</Link>
      </PageHead>
      <Tiles items={[{ k: "Open jobs", v: r.counts.open, href: "/staff/fulfilment" }, { k: "Problems", v: r.counts.issues, href: "/staff/fulfilment?filter=issues", warn: r.counts.issues > 0 },
        { k: "Late", v: r.counts.late, href: "/staff/fulfilment?filter=late", warn: r.counts.late > 0 }]} />
      <nav aria-label="Job filter" className="flex flex-wrap gap-2 my-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map(([k, t]) => <Link key={k} href={k ? `/staff/fulfilment?filter=${k}` : "/staff/fulfilment"} aria-current={k === filter ? "page" : undefined} className={`px-3 py-2 border ${k === filter ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t}</Link>)}
      </nav>
      <Listed id="jobs" order="newest" filters={["Shop"]}><div role="region" aria-label="Jobs" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="jobs">
          <caption className="sr-only">Jobs, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Job</th><th scope="col" className="p-3">Order</th><th scope="col" className="p-3">Item</th><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Ship by</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No jobs here.</td></tr>}
            {r.rows.map((j) => (
              <tr key={j.id} className="border-t border-brand-grey-dark">
                <th data-l="Job" scope="row" className="p-3 text-left"><Link href={`/staff/fulfilment/${j.id}`} className="underline font-semibold">{j.number}</Link></th>
                <td data-l="Order" className="p-3"><Link href={`/staff/orders/${j.order_id}`} className="underline">{j.order_number}</Link></td>
                <td data-l="Item" className="p-3">{j.item}</td><td data-l="Shop" className="p-3">{j.shop_name ?? "None"}</td>
                <td data-l="Status" className="p-3"><Badge s={j.status}>{JOB_STATUS[j.status] ?? j.status}</Badge>{j.issue && <span className="block text-brand-red mt-1">{JOB_ISSUE[j.issue] ?? j.issue}</span>}</td>
                <td data-l="Ship by" className="p-3">{j.ship_due ? longDay(j.ship_due) : "Not set yet"}{j.late && <span className="block text-brand-red">Late</span>}<span className="block text-brand-black/60">Came in {when(j.created_at)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
