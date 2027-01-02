import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Listed } from "@almash/kit/list/listed";
import { WHO_OWES, type Owing } from "@/features/money/written-invoice";
import { cad } from "@/features/orders/OrderSummary";
import { Live } from "@/features/staff/Live";
import { PageHead, Tiles } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Who owes" };
export const dynamic = "force-dynamic";

// Every open order and invoice, one person a row, by how late it is. The longest wait comes first.
export default async function WhoOwes() {
  const staff = await needStaff();
  const d = await read<Owing>(staff, "staff_read", "invoices_owing");
  if (!d) return <PageHead title="Who owes" purpose="Invoices are for Admin, Finance, Sales and Support." />;
  return (
    <>
      <Live topics={["orders", "money"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/invoices" className="underline">All invoices</Link></p>
      <PageHead title="Who owes" purpose="Open orders and invoices by person, the longest wait first."><a data-bm="sm" download href="/staff/invoices/owing/export" className="inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">CSV</a></PageHead>
      <div className="shop-tiles"><Tiles items={[{ k: "Owed in all", v: cad(d.total_cents), warn: d.total_cents > 0 }, ...WHO_OWES.map(([k, label]) => ({ k: label, v: cad(d[k]), warn: k === "older_cents" && d[k] > 0 }))]} /></div>
      {d.people.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">Nobody owes anything now.</p> : (
        <Listed id="owing"><div role="region" aria-label="Who owes" tabIndex={0} className="overflow-x-auto"><table className="w-full font-body text-sm"><caption className="sr-only">Who owes, the longest wait first</caption>
          <thead><tr>{["Who", "What", ...WHO_OWES.map(([, l]) => l), "Owed"].map((h, n) => <th key={h} scope="col" className={`p-2 ${n > 1 ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>{d.people.map((p) => (
            <tr key={p.email} className="border-t border-brand-grey-dark align-top">
              <td data-l="Who" className="p-2 break-words">{p.customer_id ? <Link href={`/staff/customers/${p.customer_id}`} className="underline">{p.name}</Link> : p.name}<br /><span className="text-brand-black/80 break-all">{p.email}</span></td>
              <td data-l="What" className="p-2"><ul className="flex flex-col gap-1">{p.items.map((i) => <li key={i.url}><Link href={i.url} className="underline whitespace-nowrap">{i.number}</Link> {cad(i.owed_cents)}{i.days > 0 ? `, ${i.days} ${i.days === 1 ? "day" : "days"}` : `, due ${longDay(i.due)}`}</li>)}</ul></td>
              {WHO_OWES.map(([k, l]) => <td key={k} data-l={l} className="p-2 text-right whitespace-nowrap">{p[k] ? cad(p[k]) : ""}</td>)}
              <td data-l="Owed" className="p-2 text-right whitespace-nowrap font-semibold">{cad(p.owed_cents)}</td>
            </tr>))}</tbody></table></div></Listed>)}
    </>
  );
}
