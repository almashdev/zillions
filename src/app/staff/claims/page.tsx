import Link from "next/link";
import { count } from "@/lib/count";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { CLAIM_KIND, CLAIM_STATUS } from "@/features/shop/claims";

export const metadata = { title: "Problems" };
interface Row { id: string; number: string; kind: string; status: string; order_number: string; order_id: string; customer_name: string; pieces: number; shop_name: string | null; created_at: string }
const FILTERS: Array<[string, string]> = [["", "Open and in hand"], ["open", "Waiting"], ["reprinting", "Reprinting"], ["refund_pending", "Refund on its way"], ["resolved", "Resolved"], ["declined", "Closed"], ["all", "All"]];

// Problems customers report after delivery, newest first, live. Support, Production and Admin decide each one: a
// reprint, a refund (Finance sends it) or a written answer. Every staff role reads them.
export default async function Claims({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const staff = await needStaff();
  const f = (await searchParams).filter ?? "";
  const filter = FILTERS.some(([k]) => k === f) ? f : "";
  const r = (await read<{ rows: Row[]; counts: { open: number; working: number } }>(staff, "staff_read", "claims", { filter }))!;
  return (
    <>
      <Live topics={["claims"]} />
      <PageHead title="Problems" purpose="Decide each one within a business day." />
      <Tiles items={[{ k: "Waiting for a decision", v: r.counts.open, href: "/staff/claims?filter=open", warn: r.counts.open > 0 }, { k: "Being made right", v: r.counts.working, href: "/staff/claims" }]} />
      <nav aria-label="Problem filter" className="flex flex-wrap gap-2 my-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map(([k, t]) => <Link key={k} href={k ? `/staff/claims?filter=${k}` : "/staff/claims"} aria-current={k === filter ? "page" : undefined} className={`px-3 py-2 border ${k === filter ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t}</Link>)}
      </nav>
      <Listed id="problems" filters={["Kind", "Shop"]} by={r.rows.map((c) => ({ Report: c.number, Kind: CLAIM_KIND[c.kind] ?? c.kind, Shop: c.shop_name ?? "None", Sent: when(c.created_at) }))}><div role="region" aria-label="Problems" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="claims">
          <caption className="sr-only">Problems, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Report</th><th scope="col" className="p-3">Order</th><th scope="col" className="p-3">What</th><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3">Status</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center">No problems here.</td></tr>}
            {r.rows.map((c) => (
              <tr key={c.id} className="border-t border-brand-grey-dark">
                <th data-l="Report" scope="row" className="p-3 text-left"><Link href={`/staff/claims/${c.id}`} className="underline font-semibold">{c.number}</Link><span className="block text-brand-black/60 font-normal">{when(c.created_at)}</span></th>
                <td data-l="Order" className="p-3"><Link href={`/staff/orders/${c.order_id}`} className="underline">{c.order_number}</Link><span className="block">{c.customer_name}</span></td>
                <td data-l="What" className="p-3">{CLAIM_KIND[c.kind] ?? c.kind}{c.pieces > 0 ? `, ${count(c.pieces, "piece")}` : ""}</td>
                <td data-l="Shop" className="p-3">{c.shop_name ?? "None"}</td>
                <td data-l="Status" className="p-3"><Badge s={c.status}>{CLAIM_STATUS[c.status] ?? c.status}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
