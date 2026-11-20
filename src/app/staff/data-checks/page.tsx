import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Data checks" };
interface Check { code: string; level: string; title: string; text: string }
interface View { shops: Array<{ id: string; name: string; checks: Check[] }>; orders: Array<{ id: string; number: string; checks: Check[] }> }
const List = ({ checks }: { checks: Check[] }) => (
  <ul className="text-sm flex flex-col gap-1 mt-1">{checks.map((c) => <li key={c.code}><span className={c.level === "blocking" ? "text-brand-red font-semibold" : "font-semibold"}>{c.level === "blocking" ? "Needed: " : "Check: "}</span>{c.title}. {c.text}</li>)}</ul>);

// Records with something missing or wrong: a print shop without its agreement or payout details, a postal code that
// is not in the province, an order that would ship to a mismatched address. The shop sees the same list in its portal
// and fixes it in place; staff can remind it once a day.
export default async function DataChecks() {
  const staff = await needStaff();
  const v = await read<View>(staff, "staff_read", "data_checks");
  if (!v) return <PageHead title="Data checks" purpose="This page is not available for your role." />;
  return (
    <>
      <PageHead title="Data checks" purpose="Details that are missing or do not match. Needed ones stop the work; the others are warnings. Fix an order's address with the customer before it ships." />
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Orders</h2>
      {v.orders.length === 0 ? <p className="font-body mb-8">Every open order checks out.</p> : (
        <ul className="flex flex-col gap-3 mb-8" data-testid="check-orders">{v.orders.map((o) => <li key={o.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0"><Link href={`/staff/orders/${o.id}`} className="underline font-semibold">{o.number}</Link><List checks={o.checks} /></li>)}</ul>)}
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Print shops</h2>
      {v.shops.length === 0 ? <p className="font-body">Every print shop checks out.</p> : (
        <ul className="flex flex-col gap-3" data-testid="check-shops">{v.shops.map((s) => (
          <li key={s.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0"><Link href={`/staff/print-shops/${s.id}`} className="underline font-semibold">{s.name}</Link><List checks={s.checks} />
            <div className="mt-3"><Act action="data_check_remind" label="Email the shop" tone="plain" fields={{ id: s.id }} done="Reminder sent." /></div></li>))}</ul>)}
    </>
  );
}
