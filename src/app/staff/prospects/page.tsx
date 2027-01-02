import Link from "next/link";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { ProspectForm } from "@/features/staff/ProspectForm";
import { LAW, PROSPECT_STATUS, PROSPECT_TONE, type ProspectList, type ProspectStatus } from "@/features/staff/prospects";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Find print shops" };
const FILTERS: ProspectStatus[] = ["new", "written", "answered", "applied", "stopped"];

// Print shops we would like to work with, newest first. A person writes to one at a time; nothing here sends by itself (0236).
export default async function Prospects({ searchParams }: { searchParams: Promise<{ status?: string; q?: string }> }) {
  const staff = await needStaff(), { status = "", q = "" } = await searchParams, at = FILTERS.find((f) => f === status) ?? "";
  const r = await read<ProspectList>(staff, "staff_read", "prospects", { status: at, q });
  if (!r) return <PageHead title="Find print shops" purpose="This page is for Sales and Admin." />;
  const chip = (on: boolean) => `px-3 min-h-11 inline-flex items-center border ${on ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`;
  return (
    <>
      <Live topics={["prospects"]} />
      <PageHead title="Find print shops" purpose="Write to one shop at a time, and follow up once. Nothing goes out by itself." />
      <nav aria-label="Status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        <Link href="/staff/prospects" aria-current={at === "" ? "page" : undefined} className={chip(at === "")}>All</Link>
        {FILTERS.map((f) => <Link key={f} href={`/staff/prospects?status=${f}`} aria-current={f === at ? "page" : undefined} className={chip(f === at)}>{PROSPECT_STATUS[f]} ({r.counts[f] ?? 0})</Link>)}
      </nav>
      {r.rows.length === 0 ? <p className="adm-empty mb-8">{at ? "None here." : "No print shop on the list yet. Add the first one below."}</p> : (
        <Listed id="prospects" filters={["Status", "Province"]} by={r.rows.map((x) => ({ Shop: x.name, Status: PROSPECT_STATUS[x.status], Province: x.province ?? "Not known", Added: x.created_at }))}><ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark mb-8" data-testid="prospects">{r.rows.map((x) => (
          <li key={x.id} data-row={x.id} className="p-4 font-body text-sm flex flex-wrap items-center justify-between gap-3">
            <span className="min-w-0 break-words"><Link href={`/staff/prospects/${x.id}`} className="underline font-semibold text-base">{x.name}</Link><span className="block text-brand-black/70">{[x.city, x.province].filter(Boolean).join(", ")}{x.last_at ? `${x.city || x.province ? ". " : ""}Last email ${when(x.last_at)}` : ""}</span></span>
            <span className="flex flex-wrap items-center gap-2">{x.follow && <strong>A follow-up is possible</strong>}<Badge s={PROSPECT_TONE[x.status]}>{PROSPECT_STATUS[x.status]}</Badge></span>
          </li>))}</ul></Listed>)}
      <Card title="Add a print shop"><p className="font-body text-sm mb-4">{LAW}</p><ProspectForm key={r.rows[0]?.id ?? "first"} /></Card>
    </>
  );
}
