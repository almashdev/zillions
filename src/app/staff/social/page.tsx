import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";

export const metadata = { title: "Content calendar" };
interface Post { id: string; channel: string; day: string; pillar: string; caption: string; status: string; note: string | null; by: string | null }
const TONE: Record<string, string> = { draft: "queued", approved: "ok", rejected: "declined", posted: "delivered" };
const LABEL: Record<string, string> = { draft: "Waiting for approval", approved: "Approved", rejected: "Rejected", posted: "Posted" };
const monthName = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

// The monthly content plan, written by itself for each channel. Every post waits for a person: read it, edit the
// words, approve or reject. Only an approved post can be marked as posted, so nothing goes out unapproved.
export default async function Social({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await needStaff();
  const month = (await searchParams).month;
  const v = await read<{ month: string; months: string[]; rows: Post[] }>(staff, "staff_read", "social", /^\d{4}-\d{2}-01$/.test(month ?? "") ? { month } : {});
  if (!v) return <PageHead title="Content calendar" purpose="This page is not available for your role." />;
  const waiting = v.rows.filter((r) => r.status === "draft").length;
  return (
    <>
      <PageHead title="Content calendar" purpose="Next month's plan is written on the 20th. Approve or reject each post; post the approved ones yourself and mark them posted." />
      <div className="flex flex-wrap items-center gap-3 mb-4 font-body text-sm">
        <strong>{monthName(v.month)}</strong><span>{v.rows.length} posts, {waiting} waiting</span>
        {v.months.filter((m) => m !== v.month).map((m) => <Link key={m} href={`/staff/social?month=${m}`} className="underline hover:text-brand-red inline-flex items-center min-h-11">{monthName(m)}</Link>)}
        {v.rows.length === 0 && <Act action="social_act" label="Write next month's plan" fields={{ what: "plan" }} done="Plan written." />}
      </div>
      {v.rows.length === 0 ? <p className="font-body">No plan for this month yet.</p> : (
        <ul className="grid gap-3 lg:grid-cols-2" data-testid="social-posts">
          {v.rows.map((r) => (
            <li key={r.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0">
              <p className="flex flex-wrap items-center gap-2 mb-2 text-sm"><Badge s={TONE[r.status] ?? "queued"}>{LABEL[r.status] ?? r.status}</Badge><strong>{dayName(r.day)}</strong><span className="capitalize">{r.channel}</span><span className="text-brand-black/70">{r.pillar}</span></p>
              {r.status === "posted" ? <p className="text-sm break-words">{r.caption}</p> : (
                <Act action="social_act" label={r.status === "approved" ? "Save and keep approved" : "Approve"} fields={{ what: "approve", id: r.id }} done="Approved.">
                  <label className="basis-full text-sm"><span className="sr-only">Words of the post</span><textarea name="caption" defaultValue={r.caption} required rows={4} maxLength={2200} className="w-full p-3 border border-brand-grey-dark bg-white" /></label>
                </Act>
              )}
              {r.note && <p className="text-sm mt-2">Rejected{r.by ? ` by ${r.by}` : ""}: {r.note}</p>}
              <div className="flex flex-wrap gap-3 mt-2">
                {r.status === "approved" && <Act action="social_act" label="Mark as posted" tone="plain" fields={{ what: "posted", id: r.id }} done="Marked as posted." />}
                {(r.status === "draft" || r.status === "approved") && <Act action="social_act" label="Reject" tone="plain" fields={{ what: "reject", id: r.id }} done="Rejected."><input name="note" aria-label="Why it is rejected" placeholder="Why" required className="h-11 px-3 border border-brand-grey-dark bg-white" /></Act>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
