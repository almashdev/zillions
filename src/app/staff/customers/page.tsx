import Link from "next/link";
import { phoneWords } from "@/features/staff/leads";
import { ImportForm } from "@/features/customers/ImportForm";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { SaidOnce } from "@almash/kit/ui/said";
import { Listed } from "@almash/kit/list/listed";
import { REMOVAL } from "@/features/customers/page-data";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Customers" };
interface Row { id: string; email: string; name: string | null; phone: string | null; created_at: string; imported: boolean; notes: string | null; orders: number; paid_cents: number; last_order_at: string | null }

export default async function StaffCustomers({ searchParams }: { searchParams: Promise<{ q?: string; removed?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams, q = (sp.q ?? "").slice(0, 100);
  const r = (await read<{ total: number; rows: Row[] }>(staff, "staff_read", "customers", { q }))!;
  return (
    <>
      <PageHead title="Customers" purpose={`${r.total} in all, newest first.`} />
      {sp.removed === "1" && <SaidOnce text={REMOVAL.done} params={["removed"]} className="font-body text-sm mb-3" />}
      <form action="/staff/customers" role="search" className="flex flex-wrap gap-2 mb-4">
        <label className="font-body text-sm w-full sm:w-auto">Search by name, email or phone<br /><input name="q" defaultValue={q} className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full sm:w-72" /></label>
        <button className="h-11 px-4 self-end border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">Search</button>
      </form>
      {r.rows.length === 0 ? <p className="adm-empty mb-6">{q ? "Nobody matches that search." : "No customers yet."}</p> : (
        <Listed id="customers" find={false}><div className="adm-scroll mb-6" tabIndex={0}><table className="adm-table" data-testid="customers">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th className="num">Orders</th><th className="num">Paid</th><th>Last order</th><th>Since</th></tr></thead>
          <tbody>{r.rows.map((c) => (
            <tr key={c.id}><td data-l="Name"><Link href={`/staff/customers/${c.id}`} className="underline underline-offset-2 font-semibold">{c.name ?? c.email}</Link> {c.imported && <Badge s="imported">Imported</Badge>}</td><td data-l="Email">{c.email}</td><td data-l="Phone">{phoneWords(c.phone)}</td><td data-l="Orders" className="num">{c.orders}</td><td data-l="Paid" className="num">{cad(c.paid_cents)}</td>
              <td data-l="Last order">{when(c.last_order_at)}</td><td data-l="Since">{when(c.created_at)}</td></tr>
          ))}</tbody>
        </table></div></Listed>
      )}
      {staff.role === "admin" && <details className="bg-white border border-brand-grey-dark px-4 py-1"><summary className="font-subheading font-semibold">Import customers</summary><div className="pb-4"><ImportForm /></div></details>}
    </>
  );
}
