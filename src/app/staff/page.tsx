import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";
import { NO_DASH, topAlerts, type Dash, type Todo } from "@/features/staff/today";
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

export const metadata = { title: "Today" };
const row = "bg-white border border-brand-grey-dark p-4 flex flex-wrap items-center justify-between gap-3 min-w-0";

function TodoRow({ t }: { t: Todo }) {
  return (
    <li className={`${row} ${t.priority === 1 || t.late ? "border-l-4 border-l-brand-red" : ""}`}>
      <div className="min-w-0 flex-1 basis-60">
        {t.url ? <Link href={t.url} className="font-subheading font-semibold underline underline-offset-2">{t.title}</Link> : <span className="font-subheading font-semibold">{t.title}</span>}
        <p className="font-body text-sm text-brand-black/80 break-words">{t.detail ? `${t.detail} ` : ""}{t.late ? <span className="text-brand-red font-semibold">Late, due {longDay(t.due!)}</span> : t.due ? `Due ${longDay(t.due)}` : ""}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {t.may_done && <Act action="todo_act" label="Done" tone="plain" fields={{ id: t.id, do: "done" }} done="Done." />}
        <Act action="todo_act" label="Tomorrow" tone="plain" fields={{ id: t.id, do: "later" }} done="Back tomorrow at 8." />
      </div>
    </li>
  );
}

// Today: the queues with work in them, the person's To-dos (the database opens and closes them), the hottest leads and the newest alerts.
export default async function StaffHome() {
  const staff = await needStaff();
  // its own fallback: a read that fails (the database busy) leaves the page up and says so (the reference platform's Release 46)
  const got = await read<Dash>(staff, "staff_read", "dashboard").catch(() => null);
  const d = got ?? NO_DASH;
  const money = staff.role === "admin" || staff.role === "finance";
  return (
    <>
      <Live topics={["orders", "leads", "alerts", "money", "fulfilment", "claims", "quotes"]} />
      <PageHead title="Today" kicker={`${staff.name}, ${staff.role}`} />
      {got ? null : <p role="status" className="font-body bg-white border-l-4 border-brand-red p-4 mb-4">Today did not load this time. The page tries again in a moment.</p>}
      {d.queues.length > 0 && <section aria-label="Work waiting" data-testid="queues"><Tiles items={d.queues.map((q) => ({ k: q.k, v: String(q.n), href: q.url, warn: q.now }))} /></section>}
      <section aria-labelledby="todo-h" className="mb-8">
        <h2 id="todo-h" className="text-2xl mb-3">To do</h2>
        {d.todos.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">{d.queues.length ? "Nothing with your name on it. Start with the boxes above." : "Nothing needs you right now."}</p> : (
          <>
            <ul className="flex flex-col gap-2" data-testid="todos">{d.todos.slice(0, 6).map((t) => <TodoRow key={t.id} t={t} />)}</ul>
            {d.todos.length > 6 && <details className="mt-2 font-body text-sm"><summary>{d.todos.length - 6} more</summary><ul className="flex flex-col gap-2">{d.todos.slice(6).map((t) => <TodoRow key={t.id} t={t} />)}</ul></details>}
          </>
        )}
      </section>
      {d.hot.length > 0 && <section aria-labelledby="hot-h" className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 id="hot-h" className="text-2xl">Hottest leads</h2><Link href="/staff/leads" className="font-body text-sm underline inline-flex items-center min-h-11">All open leads</Link></div>
        <ul className="grid gap-2 md:grid-cols-2" data-testid="hot-leads">{d.hot.map((l) => (
          <li key={l.id} className="bg-white border border-brand-grey-dark border-l-4 border-l-brand-red p-4 min-w-0">
            <p className="flex flex-wrap items-baseline justify-between gap-2"><Link href={`/staff/leads/${l.id}`} className="font-subheading font-semibold underline underline-offset-2">{l.name}</Link>{l.value_cents ? <span className="font-body text-sm">{cad(l.value_cents)}</span> : null}</p>
            <p className="font-body text-sm text-brand-black/80">{l.heat.why.join(". ")}. {l.owner_name ? `With ${l.owner_name}.` : <strong className="text-brand-red">No owner.</strong>}</p>
          </li>))}</ul>
      </section>}
      <section aria-labelledby="alerts-h">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 id="alerts-h" className="text-2xl">Alerts</h2>
          {d.alerts.length > 0 && <span className="flex flex-wrap items-center gap-4"><Link href="/staff/alerts" className="font-body text-sm underline inline-flex items-center min-h-11">{d.alerts.length > 1 ? `See all ${d.alerts.length}` : "See all"}</Link><Act action="alert_read_all" label="Mark all as read" tone="plain" done="All marked as read." /></span>}</div>
        {d.alerts.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">No new alert.</p> : (
          <ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark" data-testid="alerts">{topAlerts(d.alerts).map((a) => (
            <li key={a.id} className="p-3 font-body text-sm min-w-0">{a.tier === "urgent" && <Badge s="urgent">Urgent</Badge>} <Link href={a.n > 1 ? "/staff/alerts" : a.url} className="font-semibold underline underline-offset-2">{a.title}{a.n > 1 ? ` (${a.n})` : ""}</Link> <span className="text-brand-black/80 break-words">{a.n > 1 ? "Newest" : a.body} {when(a.created_at)}</span></li>))}</ul>
        )}
      </section>
      <p className="font-body text-sm text-brand-black/80 mt-6">Paid today: {d.orders_today} {d.orders_today === 1 ? "order" : "orders"}{money ? `, ${cad(d.paid_today_cents)}` : ""}. In production: {d.orders_open}.{staff.role === "admin" ? ` Emails: ${d.emails_queued} waiting, ${d.emails_failed} failed this week.` : ""}</p>
      <div className="mt-6 max-w-xl"><AppAlertsCard /></div>
    </>
  );
}
