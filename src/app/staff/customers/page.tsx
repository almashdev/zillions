import { ImportForm } from "@/features/customers/ImportForm";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Customers" };
interface Row { id: string; email: string; name: string | null; phone: string | null; created_at: string; imported: boolean; notes: string | null; orders: number; paid_cents: number; last_order_at: string | null }

export default async function StaffCustomers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await needStaff();
  const q = ((await searchParams).q ?? "").slice(0, 100);
  const r = (await read<{ total: number; rows: Row[] }>(staff, "staff_read", "customers", { q }))!;
  return (
    <>
      <PageHead title="Customers" purpose={`Everyone who ordered, signed in or was imported: ${r.total} in all, newest first.`} />
      <form action="/staff/customers" role="search" className="flex flex-wrap gap-2 mb-4">
        <label className="font-body text-sm w-full sm:w-auto">Search by name, email or phone<br /><input name="q" defaultValue={q} className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full sm:w-72" /></label>
        <button className="h-11 px-4 self-end border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">Search</button>
      </form>
      {r.rows.length === 0 ? <p className="adm-empty mb-6">{q ? "Nobody matches that search." : "No customers yet."}</p> : (
        <div className="adm-scroll mb-6" tabIndex={0}><table className="adm-table" data-testid="customers">
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th className="num">Orders</th><th className="num">Paid</th><th>Last order</th><th>Since</th><th>Notes</th></tr></thead>
          <tbody>{r.rows.map((c) => (
            <tr key={c.id}><td>{c.name ?? ""} {c.imported && <Badge s="imported">Imported</Badge>}</td><td>{c.email}</td><td>{c.phone ?? ""}</td><td className="num">{c.orders}</td><td className="num">{cad(c.paid_cents)}</td>
              <td>{when(c.last_order_at)}</td><td>{when(c.created_at)}</td><td>{c.notes ?? ""}</td></tr>
          ))}</tbody>
        </table></div>
      )}
      {staff.role === "admin" && <Card title="Import customers"><ImportForm /></Card>}
    </>
  );
}
