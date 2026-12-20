import "@almash/kit/social/social.css";
import { SocialPlanView, SOCIAL_INTRO, channelName, dayName, type SocialFormProps, type SocialPlan, type SocialPost } from "@almash/kit/social";

type Plan = Omit<SocialPlan, "rows"> & { rows: Array<SocialPost & { note: string | null }> };
import { Act } from "@/features/staff/Act";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { SITE } from "@/lib/site-seo";

export const metadata = { title: "Content calendar" };
const DONE: Record<string, string> = { save: "Saved as a draft: approve it again.", regenerate: "Written again. Read it, then approve it.", approve: "Approved.", approve_all: "Every draft is approved.", reject: "Rejected.", posted: "Marked as posted." };

// The monthly content plan (almash REQ-008), built once in the kit (REQ-078, kit social), written by itself for each
// channel. Every post waits for a person: read it, edit the words, approve or reject with a reason. Only an approved
// post can be marked as posted, so nothing goes out unapproved.
function Form({ label, hidden, quiet, children }: SocialFormProps) {
  return (
    <Act action="social_act" label={label} tone={quiet ? "plain" : "red"} fields={{ what: hidden.do, id: hidden.id }} done={DONE[hidden.do]}>
      {children}
      {hidden.do === "reject" ? <input name="note" aria-label="Why it is rejected" placeholder="Why" required minLength={3} maxLength={300} className="h-11 px-3 border border-brand-grey-dark bg-white" /> : null}
    </Act>
  );
}

export default async function Social({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await needStaff();
  const month = (await searchParams).month;
  const v = await read<Plan>(staff, "staff_read", "social", /^\d{4}-\d{2}-01$/.test(month ?? "") ? { month } : {});
  if (!v) return <PageHead title="Content calendar" purpose="This page is not available for your role." />;
  return (
    <>
      <PageHead title="Content calendar" purpose={SOCIAL_INTRO} />
      {v.rows.length === 0 ? <div className="mb-4"><Act action="social_act" label="Write next month's plan" fields={{ what: "plan" }} done="Plan written." /></div> : null}
      <div className="font-body"><SocialPlanView plan={v} origin={SITE.origin} monthHref={(m) => `/staff/social?month=${m}`} Form={Form} /></div>
      {v.rows.some((r) => r.note) ? (
        <section className="mt-6 font-body text-sm" aria-labelledby="social-why"><h2 id="social-why" className="font-semibold mb-2">Why posts were rejected</h2>
          <ul className="grid gap-1">{v.rows.filter((r) => r.note).map((r) => <li key={r.id}>{dayName(r.day)}, {channelName(r.channel)}: {r.note}{r.by ? ` (${r.by})` : ""}</li>)}</ul></section>) : null}
    </>
  );
}
