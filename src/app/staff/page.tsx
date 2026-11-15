import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { PageHead, Tiles } from "@/features/staff/kit";
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

export const metadata = { title: "Today" };
interface Dash { orders_open: number; orders_today: number; paid_today_cents: number; leads_new: number; leads_unassigned: number; emails_queued: number; emails_failed: number;
  alerts: Array<{ id: string; title: string; body: string | null; url: string; tier: string; created_at: string }> }

export default async function StaffHome() {
  const staff = await needStaff();
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const got = await read<Dash>(staff, "staff_read", "dashboard").catch(() => null);
  const d: Dash = got ?? { orders_open: 0, orders_today: 0, paid_today_cents: 0, leads_new: 0, leads_unassigned: 0, emails_queued: 0, emails_failed: 0, alerts: [] };
  const tiles = [{ k: "Orders in production", v: String(d.orders_open), href: "/staff/orders?status=in_production" }, { k: "Paid today", v: String(d.orders_today), sub: cad(d.paid_today_cents), href: "/staff/orders" },
    { k: "New leads", v: String(d.leads_new), href: "/staff/leads?status=new" }, { k: "Leads with no owner", v: String(d.leads_unassigned), href: "/staff/leads", warn: d.leads_unassigned > 0 }];
  return (
    <>
      <Live topics={["orders", "leads", "alerts", "money"]} />
      <PageHead title="Today" kicker={`${staff.name}, ${staff.role}`} purpose="What needs you now: orders, leads and alerts. It updates by itself." />
      {got ? null : <p role="status" className="font-body bg-white border-l-4 border-brand-red p-4 mb-4">Today did not load this time. The page tries again in a moment.</p>}
      <Tiles items={tiles} />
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
      <div className="mt-8 max-w-xl"><AppAlertsCard /></div>
      <p className="font-body text-sm text-brand-black/80 mt-8">Email queue: {d.emails_queued} waiting, {d.emails_failed} failed in the last 7 days.</p>
    </>
  );
}
