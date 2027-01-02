import { TodayHero, type TodayTile } from "@almash/kit/ui/today";
import "@almash/kit/ui/today.css";
import { torontoAt, weekdayDateTo } from "@almash/kit/time";
import { CircleAlert, ClipboardList, Factory, Inbox, ListChecks, MessageCircle, Package, Star, Users, Wallet } from "lucide-react";
import { longDay } from "@/lib/clock";
import { staffMenu } from "@/features/staff/nav";
import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { Badge, LINK_BTN } from "@/features/staff/kit";
import { NO_DASH, topAlerts, type Dash, type Todo } from "@/features/staff/today";
import { AppAlertsCard } from '@/features/push/AppAlertsCard';

export const metadata = { title: "Today" };
const list = "today-rows bg-white border border-brand-grey-dark";
// the picture on a tile, by the page its queue opens
const ICONS = { inbox: Inbox, chat: MessageCircle, leads: Users, quotes: ClipboardList, claims: CircleAlert, orders: Package, fulfilment: Factory, payouts: Wallet, disputes: CircleAlert, reviews: Star };
function icon(url: string) { const I = ICONS[url.split(/[/?]/)[2] as keyof typeof ICONS] ?? ListChecks; return <I />; }

function TodoRow({ t }: { t: Todo }) {
  return (
    <li className={`today-row ${t.priority === 1 || t.late ? "shadow-[inset_4px_0_0_#cc0000]" : ""}`}>
      <div className="today-row__main">
        {t.url ? <Link href={t.url} className="today-row__open font-subheading">{t.title}</Link> : <span className="font-subheading font-semibold">{t.title}</span>}
        <p className="font-body text-sm text-brand-black/80 break-words">{t.detail ? `${t.detail} ` : ""}{t.late ? <span className="text-brand-red font-semibold">Late, due {longDay(t.due!)}</span> : t.due ? `Due ${longDay(t.due)}` : ""}</p>
      </div>
      <div className="today-row__acts flex-wrap">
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
  const now = new Date(), hour = torontoAt(now)?.hour ?? 12;
  const urgent = d.queues.some((q) => q.now);
  const lead = !got ? "Today did not load this time. The page tries again in a moment."
    : d.todos.length ? `${d.todos.length} ${d.todos.length === 1 ? "thing" : "things"} on your To do list.${urgent ? " The red boxes cannot wait." : ""}`
    : urgent ? "Nothing with your name on it. The red boxes cannot wait."
    : d.queues.length ? "Nothing with your name on it. Start with the boxes below." : "Nothing needs you right now.";
  const tiles: TodayTile[] = got ? [
    ...d.queues.map((q) => ({ label: q.k, value: q.n, href: q.url, urgent: q.now, icon: icon(q.url) })),
    { label: "To do", value: d.todos.length, href: "#todo-h", urgent: d.todos.some((t) => t.priority === 1 || t.late), icon: <ListChecks /> }
  ] : [];
  return (
    <>
      <Live topics={["orders", "leads", "alerts", "money", "fulfilment", "claims", "quotes"]} />
      <section aria-label={d.queues.length ? "Work waiting" : undefined} data-testid={d.queues.length ? "queues" : undefined}>
        {/* the three pages this role opens most, from its own menu */}
        <TodayHero link={Link} eyebrow={`${weekdayDateTo(now)} · ${staff.name}, ${staff.role}`} title={`Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}`} lead={lead}
          actions={staffMenu(staff.role).main.filter(([href]) => href !== "/staff").slice(0, 3).map(([href, label]) => ({ href, label }))} tiles={tiles} />
      </section>
      <section aria-labelledby="todo-h" className="mb-8">
        <h2 id="todo-h" className="text-2xl mb-3 scroll-mt-4">To do</h2>
        {d.todos.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">{d.queues.length ? "Nothing with your name on it. Start with the boxes above." : "Nothing needs you right now."}</p> : (
          <>
            <ul className={list} data-testid="todos">{d.todos.slice(0, 6).map((t) => <TodoRow key={t.id} t={t} />)}</ul>
            {d.todos.length > 6 && <details className="mt-2 font-body text-sm"><summary>{d.todos.length - 6} more</summary><ul className={list}>{d.todos.slice(6).map((t) => <TodoRow key={t.id} t={t} />)}</ul></details>}
          </>
        )}
      </section>
      {d.hot.length > 0 && <section aria-labelledby="hot-h" className="mb-8">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 id="hot-h" className="text-2xl">Hottest leads</h2><Link href="/staff/leads" className={LINK_BTN}>All open leads</Link></div>
        <ul className={list} data-testid="hot-leads">{d.hot.map((l) => (
          <li key={l.id} className="today-row shadow-[inset_4px_0_0_#cc0000]">
            <div className="today-row__main">
              <Link href={`/staff/leads/${l.id}`} className="today-row__open font-subheading break-words">{l.name}{l.value_cents ? <span className="font-body font-normal text-sm"> {cad(l.value_cents)}</span> : null}</Link>
              <p className="font-body text-sm text-brand-black/80">{l.heat.why.join(". ")}. {l.owner_name ? `With ${l.owner_name}.` : <strong className="text-brand-red">No owner.</strong>}</p>
            </div>
          </li>))}</ul>
      </section>}
      <section aria-labelledby="alerts-h">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3"><h2 id="alerts-h" className="text-2xl">Alerts</h2>
          {d.alerts.length > 0 && <span className="flex flex-wrap items-center gap-4"><Link href="/staff/alerts" className={LINK_BTN}>{d.alerts.length > 1 ? `See all ${d.alerts.length}` : "See all"}</Link><Act action="alert_read_all" label="Mark all as read" tone="plain" done="All marked as read." /></span>}</div>
        {d.alerts.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">No new alert.</p> : (
          <ul className={list} data-testid="alerts">{topAlerts(d.alerts).map((a) => (
            <li key={a.id} className="today-row font-body text-sm">
              <div className="today-row__main">
                {a.tier === "urgent" && <Badge s="urgent">Urgent</Badge>}
                <Link href={a.n > 1 ? "/staff/alerts" : a.url} className="today-row__open">{a.title}{a.n > 1 ? ` (${a.n})` : ""}</Link>
                <p className="text-brand-black/80 break-words">{a.n > 1 ? "Newest" : a.body} {when(a.created_at)}</p>
              </div>
            </li>))}</ul>
        )}
      </section>
      <p className="font-body text-sm text-brand-black/80 mt-6">Paid today: {d.orders_today} {d.orders_today === 1 ? "order" : "orders"}{money ? `, ${cad(d.paid_today_cents)}` : ""}. In production: {d.orders_open}.{staff.role === "admin" ? ` Emails: ${d.emails_queued} waiting, ${d.emails_failed} failed this week.` : ""}</p>
      <div className="mt-6 max-w-xl"><AppAlertsCard /></div>
    </>
  );
}
