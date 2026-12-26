import Link from "next/link";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { METHOD, SHOP_STATUS } from "@/features/shop/labels";
import { ShopForm } from "@/features/shop/ShopForm";
import { printShopSave } from "@/server/fulfilment-actions";

export const metadata = { title: "Print shops" };
interface Shop { id: string; name: string; status: string; email: string; capabilities: string[]; service_provinces: string[]; capacity_per_day: number; open_pieces: number; jobs_done: number; created_at: string; address: Record<string, string>; agreement_signed_at: string | null; is_test: boolean; first_choice: boolean }
const FILTERS: Array<[string, string]> = [["", "All"], ["applied", "Applications"], ["approved", "Setting up"], ["active", "Active"], ["paused", "Paused"]];

// Partner print shops, newest first. Applications from the public form arrive here; Admin approves, the shop signs and is active.
export default async function PrintShops({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await needStaff();
  const st = (await searchParams).status ?? "";
  const status = FILTERS.some(([k]) => k === st) ? st : "";
  const r = (await read<{ rows: Shop[] }>(staff, "staff_read", "print_shops", { status }))!;
  return (
    <>
      <Live topics={["fulfilment"]} />
      <PageHead title="Print shops" purpose="Active once approved, signed, and complete with methods, rates and address." />
      <nav aria-label="Shop status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map(([k, t]) => <Link key={k} href={k ? `/staff/print-shops?status=${k}` : "/staff/print-shops"} aria-current={k === status ? "page" : undefined} className={`px-3 py-2 border ${k === status ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t}</Link>)}
      </nav>
      <Listed id="print-shops" filters={["Area"]}><div role="region" aria-label="Print shops" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark mb-8">
        <table className="w-full font-body text-sm" data-testid="print-shops">
          <caption className="sr-only">Print shops, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Methods</th><th scope="col" className="p-3">Area</th><th scope="col" className="p-3 text-right">Open pieces</th><th scope="col" className="p-3">Since</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No print shops here yet.</td></tr>}
            {r.rows.map((s) => (
              <tr key={s.id} className="border-t border-brand-grey-dark">
                <th data-l="Shop" scope="row" className="p-3 text-left"><Link href={`/staff/print-shops/${s.id}`} className="underline font-semibold">{s.name}</Link><span className="block font-normal text-brand-black/70">{s.address?.city ?? ""}</span></th>
                <td data-l="Status" className="p-3"><Badge s={s.status}>{SHOP_STATUS[s.status] ?? s.status}</Badge>{s.is_test && <span className="ml-2 font-semibold">Test</span>}{s.first_choice && <span className="block mt-1 font-semibold">First choice</span>}</td>
                <td data-l="Methods" className="p-3">{s.capabilities.map((c) => METHOD[c] ?? c).join(", ") || "None yet"}</td>
                <td data-l="Area" className="p-3">{s.service_provinces.length ? s.service_provinces.join(", ") : "All Canada"}</td>
                <td data-l="Open pieces" className="p-3 text-right">{s.open_pieces} of {s.capacity_per_day}/day</td><td data-l="Since" className="p-3">{when(s.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
      {staff.role === "admin" && <Card title="Add a print shop"><ShopForm action={printShopSave} v={{}} admin isNew /></Card>}
    </>
  );
}
