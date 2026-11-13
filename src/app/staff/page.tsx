import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Today" };
interface Dash { orders_open: number; orders_today: number; paid_today_cents: number; leads_new: number; leads_unassigned: number; emails_queued: number; emails_failed: number;
  alerts: Array<{ id: string; title: string; body: string | null; url: string; tier: string; created_at: string }> }

export default async function StaffHome() {
  const staff = await needStaff();
  const d = (await read<Dash>(staff, "staff_read", "dashboard"))!;
  const tiles: Array<[string, string, string]> = [["Orders in production", String(d.orders_open), "/staff/orders"], ["Paid today", `${d.orders_today} (${cad(d.paid_today_cents)})`, "/staff/orders"],
    ["New leads", String(d.leads_new), "/staff/leads"], ["Leads with no owner", String(d.leads_unassigned), "/staff/leads"]];
  return (
    <>
      <Live topics={["orders", "leads", "alerts", "money"]} />
      <h1 className="font-display text-4xl tracking-widest mb-6">Today</h1>
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {tiles.map(([label, value, href]) => <li key={label}><Link href={href} className="block bg-white border border-brand-grey-dark p-5 hover:border-brand-red"><span className="block font-display text-3xl tracking-widest text-brand-red">{value}</span><span className="font-subheading text-xs uppercase tracking-widest">{label}</span></Link></li>)}
      </ul>
      <h2 className="text-2xl mb-3">Alerts</h2>
      {d.alerts.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">Nothing needs you right now.</p> : (
        <ul className="flex flex-col gap-2">
          {d.alerts.map((a) => (
            <li key={a.id} className="bg-white border-l-4 border-brand-red p-4 flex flex-wrap items-center justify-between gap-3">
              <div><Link href={a.url} className="font-subheading font-semibold underline underline-offset-2">{a.title}</Link><p className="font-body text-sm text-brand-black/80">{a.body} {when(a.created_at)}</p></div>
              <Act action="alert_read" label="Mark as read" tone="plain" fields={{ id: a.id }} done="Marked as read." />
            </li>
          ))}
        </ul>
      )}
      <p className="font-body text-sm text-brand-black/80 mt-8">Email queue: {d.emails_queued} waiting, {d.emails_failed} failed in the last 7 days.</p>
    </>
  );
}
