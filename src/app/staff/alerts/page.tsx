import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";

export const metadata = { title: "Alerts" };
interface Row { id: string; title: string; body: string | null; url: string; tier: string; grp: string; created_at: string; read_at: string | null }

// Your alerts, unread first or all, newest first. The Today page shows the same unread ones; this desk keeps the history.
export default async function StaffAlerts({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await needStaff();
  const show = (await searchParams).show === "all" ? "all" : "unread";
  const d = (await read<{ unread: number; urgent: number; rows: Row[] }>(staff, "staff_read", "alerts_desk", { show }))!;
  return (
    <>
      <Live topics={["alerts"]} />
      <PageHead title="Alerts" purpose="Everything the system raised for you, newest first. Urgent ones also reach your phone. It updates by itself." />
      <Tiles items={[{ k: "Unread", v: String(d.unread), href: "/staff/alerts" }, { k: "Urgent and unread", v: String(d.urgent), href: "/staff/alerts", warn: d.urgent > 0 }]} />
      <nav aria-label="Alert filter" className="flex flex-wrap items-center gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {(["unread", "all"] as const).map((f) => <Link key={f} href={f === "all" ? "/staff/alerts?show=all" : "/staff/alerts"} aria-current={f === show ? "page" : undefined} className={`px-3 py-2 border ${f === show ? "bg-brand-black text-white" : "bg-white"}`}>{f === "all" ? "All" : "Unread"}</Link>)}
        {d.unread > 0 && <span className="ml-auto"><Act action="alert_read_all" label="Mark all as read" tone="plain" done="All marked as read." /></span>}
      </nav>
      {d.rows.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">{show === "all" ? "No alerts yet." : "Nothing needs you right now."}</p> : (
        <ul className="flex flex-col gap-2">
          {d.rows.map((a) => (
            <li key={a.id} className={`bg-white border-l-4 ${a.read_at ? "border-brand-grey-dark" : "border-brand-red"} p-4 flex flex-wrap items-center justify-between gap-3`}>
              <div>
                <Link href={a.url} className="font-subheading font-semibold underline underline-offset-2">{a.title}</Link>
                <p className="font-body text-sm text-brand-black/80">{a.body} {when(a.created_at)}</p>
              </div>
              <div className="flex items-center gap-3">
                {a.tier === "urgent" && <Badge s="error">Urgent</Badge>}
                {a.read_at ? <span className="font-body text-sm">Read</span> : <Act action="alert_read" label="Mark as read" tone="plain" fields={{ id: a.id }} done="Marked as read." />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
