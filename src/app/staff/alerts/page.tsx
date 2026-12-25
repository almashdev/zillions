import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read } from "@/features/staff/need";
import { PageHead, Tiles } from "@/features/staff/kit";
import { groupPerson } from "@almash/kit/alerts";
import { AlertList } from "@almash/kit/alerts/list";
import { OpenedSeen } from "@almash/kit/alerts/seen";
import { seeAlerts } from "@/server/alert-seen-actions";
import "@almash/kit/alerts/alert-list.css";

export const metadata = { title: "Alerts" };
interface Row { id: string; title: string; body: string | null; url: string; tier: string; grp: string; created_at: string; read_at: string | null }

// Your alerts, unread first or all, newest first. The Today page shows the same unread ones; this desk keeps the history.
export default async function StaffAlerts({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await needStaff();
  const show = (await searchParams).show === "all" ? "all" : "unread";
  const d = (await read<{ unread: number; urgent: number; rows: Row[] }>(staff, "staff_read", "alerts_desk", { show }))!;
  const back = show === "all" ? { href: "/staff/alerts" } : {};   // the counts lead to the unread list, not to the page they stand on
  return (
    <>
      <Live topics={["alerts"]} />
      <PageHead title="Alerts" purpose="Everything the system raised for you, newest first. Urgent ones also reach your phone. It updates by itself." />
      <Tiles items={[{ k: "Unread", v: String(d.unread), ...back }, { k: "Urgent and unread", v: String(d.urgent), ...back, warn: d.urgent > 0 }]} />
      <nav aria-label="Alert filter" className="flex flex-wrap items-center gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {(["unread", "all"] as const).map((f) => <Link key={f} href={f === "all" ? "/staff/alerts?show=all" : "/staff/alerts"} aria-current={f === show ? "page" : undefined} className={`px-3 py-2 border ${f === show ? "bg-brand-black text-white" : "bg-white"}`}>{f === "all" ? "All" : "Unread"}</Link>)}
        {d.unread > 0 && <span className="ml-auto"><Act action="alert_read_all" label="Mark all as read" tone="plain" done="All marked as read." /></span>}
      </nav>
      <OpenedSeen cards={groupPerson(d.rows).map((g) => g.lines.map((l) => l.id))} seen={seeAlerts}><AlertList items={d.rows} empty={show === "all" ? "No alerts yet." : "Nothing needs you right now."}
        acts={(g) => (g.unread ? <Act action="alert_read" label="Mark as read" tone="plain" fields={{ ids: g.lines.map((l) => l.id).join(",") }} done="Marked as read." /> : <span className="font-body text-sm">Read</span>)} /></OpenedSeen>
    </>
  );
}
