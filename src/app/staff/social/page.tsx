import Link from "next/link";
import "@almash/kit/social/social.css";
import { SocialPlanView, channelName, dayName, type SocialFormProps, type SocialPlan, type SocialPost } from "@almash/kit/social";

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
const formFor = (rows: Plan["rows"], whole: boolean) => function Form({ label, hidden, quiet, children }: SocialFormProps) {
  if (hidden.do === "approve_all" && !whole) return null; // it approves the whole month, so it shows only beside the whole month
  const form = (
    <Act action="social_act" label={label} tone={quiet ? "plain" : "red"} fields={{ what: hidden.do, id: hidden.id }} done={DONE[hidden.do]}>
      {children}
      {hidden.do === "reject" ? <input name="note" aria-label="Why it is rejected" placeholder="Why" required minLength={3} maxLength={300} className="h-11 px-3 border border-brand-grey-dark bg-white" /> : null}
    </Act>
  );
  // the words are read as they are; the box to change them and the refusal sit behind a tap
  if (hidden.do === "save") return <details><summary>{rows.find((r) => r.id === hidden.id)?.caption ?? "The words"}</summary>{form}</details>;
  if (hidden.do === "reject") return <details><summary>{label}</summary>{form}</details>;
  return form;
};
const weekOf = (day: string) => Math.min(4, Math.ceil(Number(day.slice(8, 10)) / 7));

export default async function Social({ searchParams }: { searchParams: Promise<{ month?: string; week?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams, month = sp.month;
  const v = await read<Plan>(staff, "staff_read", "social", /^\d{4}-\d{2}-01$/.test(month ?? "") ? { month } : {});
  if (!v) return <PageHead title="Content calendar" purpose="This page is not available for your role." />;
  const weeks = [...new Set(v.rows.map((r) => weekOf(r.day)))].sort(), first = weekOf((v.rows.find((r) => r.status === "draft") ?? v.rows[0])?.day ?? "2000-01-01");
  const week = sp.week === "all" ? 0 : weeks.includes(Number(sp.week)) ? Number(sp.week) : first, rows = week ? v.rows.filter((r) => weekOf(r.day) === week) : v.rows;
  const to = (w: string) => `/staff/social?month=${v.month}&week=${w}`;
  return (
    <>
      <PageHead title="Content calendar" purpose="Read, change or approve each post. Nothing goes out before a person approves it." />
      {v.rows.length > 0 && <nav aria-label="Week" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">{[...weeks.map((w) => [String(w), w === 4 ? "From day 22" : `Days ${w * 7 - 6} to ${w * 7}`] as const), ["all", "Whole month"] as const].map(([w, t]) => { const on = w === (week ? String(week) : "all"); return <Link key={w} href={to(w)} aria-current={on ? "page" : undefined} className={`px-3 py-2 border ${on ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t}</Link>; })}</nav>}
      {v.rows.length === 0 ? <div className="mb-4"><Act action="social_act" label="Write next month's plan" fields={{ what: "plan" }} done="Plan written." /></div> : null}
      <div className="font-body"><SocialPlanView plan={{ ...v, rows }} origin={SITE.origin} monthHref={(m) => `/staff/social?month=${m}`} Form={formFor(rows, week === 0)} /></div>
      {v.rows.some((r) => r.note) ? (
        <section className="mt-6 font-body text-sm" aria-labelledby="social-why"><h2 id="social-why" className="font-semibold mb-2">Why posts were rejected</h2>
          <ul className="grid gap-1">{v.rows.filter((r) => r.note).map((r) => <li key={r.id}>{dayName(r.day)}, {channelName(r.channel)}: {r.note}{r.by ? ` (${r.by})` : ""}</li>)}</ul></section>) : null}
    </>
  );
}
