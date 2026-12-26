import Link from "next/link";
import { CopyButton } from "@/features/ui/CopyLine";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Listings" };
interface Row { id: string; code: string; kind: string; channel: string; area: string; service: string | null; title: string; body: string; status: string; posted_url: string | null; created_at: string; posted_at: string | null; by: string | null; leads: number; won: number }
const KIND: Record<string, string> = { print_shop: "Print shops wanted", customer: "For customers" };
const SERVICE: Record<string, string> = { screen_print: "Screen printing", embroidery: "Embroidery", dtf: "DTF", dtg: "DTG" };
const CHANNEL: Record<string, string> = { kijiji: "Kijiji", facebook: "Facebook Marketplace", linkedin: "LinkedIn", indeed: "Indeed", nextdoor: "Nextdoor", other: "Other" };
const SHOW = [["", "To post"], ["posted", "Posted"], ["ended", "Ended"]] as const;
const input = "h-11 px-3 border border-brand-grey-dark bg-white";

// Listings on the marketplaces (print shop recruiting and customer listings). A draft is written from the area with a
// tracked link; staff post it by hand on the marketplace (none offers a way to post for us) and mark it posted here.
// Each listing shows the leads its link brought.
export default async function Listings({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const staff = await needStaff();
  const ask = (await searchParams).show, show = ask === "posted" || ask === "ended" ? ask : "";
  const v = await read<{ rows: Row[]; shops: Array<{ province: string; active: number }> }>(staff, "staff_read", "listings");
  if (!v) return <PageHead title="Listings" purpose="This page is not available for your role." />;
  const rows = v.rows.filter((l) => l.status === (show || "draft"));
  return (
    <>
      <PageHead title="Listings" purpose="Write a set for an area, copy it to the marketplace, then mark it posted." />
      <p className="font-body text-sm mb-4">Active print shops: {v.shops.length ? v.shops.map((s) => `${s.province ?? 'no province set'} ${s.active}`).join(", ") : "none yet"}. Recruit where there are few.</p>
      <section className="bg-white border border-brand-grey-dark p-4 mb-6" aria-label="New listing">
        <Act action="listing_act" label="Write the set" fields={{ what: "set" }} done="Written. Check them below.">
          <label className="font-body text-sm">For<br /><select name="kind" className={input}><option value="print_shop">Print shops wanted</option><option value="customer">Customers</option></select></label>
          <label className="font-body text-sm">Where it goes<br /><select name="channel" className={input}>{Object.entries(CHANNEL).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label className="font-body text-sm">City or area<br /><input name="area" required maxLength={80} className={input} /></label>
        </Act>
      </section>
      <nav aria-label="Listing status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">{SHOW.map(([k, t]) => <Link key={k} href={k ? `/staff/listings?show=${k}` : "/staff/listings"} aria-current={k === show ? "page" : undefined} className={`px-3 py-2 border ${k === show ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t} ({v.rows.filter((l) => l.status === (k || "draft")).length})</Link>)}</nav>
      {rows.length === 0 ? <p className="adm-empty">{show ? "None here yet." : "Nothing to post. Write a set above."}</p> : (
        <Listed id="listings" filters={["Service", "Channel", "Area"]} by={rows.map((l) => ({ Title: l.title, Service: l.service ? SERVICE[l.service] ?? l.service : "", Channel: CHANNEL[l.channel] ?? l.channel, Area: l.area, Added: when(l.posted_at ?? l.created_at) }))}><ul className="flex flex-col gap-4" data-testid="listings">
          {rows.map((l) => (
            <li key={l.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0">
              <p className="flex flex-wrap items-center gap-2 mb-2"><Badge s={l.status === "posted" ? "ok" : l.status === "ended" ? "withdrawn" : "queued"}>{l.status === "posted" ? "Posted" : l.status === "ended" ? "Ended" : "Draft"}</Badge>
                <span>{l.service ? `${SERVICE[l.service]}, ` : ""}{KIND[l.kind]?.toLowerCase()}, {CHANNEL[l.channel] ?? l.channel}, {l.area}</span><span className="text-brand-black/70">{when(l.posted_at ?? l.created_at)}{l.by ? `, ${l.by}` : ""}</span><strong>{l.leads} {l.leads === 1 ? "lead" : "leads"}, {l.won} won</strong></p>
              <h2 className="text-lg mb-1 break-words">{l.title}</h2>
              <details className="text-sm"><summary>Read the text</summary><p className="whitespace-pre-line break-words pb-3">{l.body}</p></details>
              {l.status === "draft" && <details className="text-sm"><summary>Change the words</summary><div className="pb-3"><Act action="listing_act" label="Save" tone="plain" fields={{ what: "save", id: l.id }} done="Saved.">
                <label className="font-body text-sm basis-full">Title<br /><input name="title" defaultValue={l.title} required maxLength={120} className={`${input} w-full`} /></label>
                <label className="font-body text-sm basis-full">Text<br /><textarea name="body" defaultValue={l.body} required rows={12} className="w-full p-3 border border-brand-grey-dark bg-white" /></label>
              </Act></div></details>}
              <div className="flex flex-wrap items-end gap-3 mt-3">
                {l.status !== "ended" && <><CopyButton what="the title" label="Copy title" value={l.title} /><CopyButton what="the text" label="Copy text" value={l.body} /></>}
                {l.status !== "ended" && <Act action="listing_act" label={l.status === "posted" ? "Update the address" : "Mark as posted"} fields={{ what: "posted", id: l.id }} done="Marked as posted.">
                  <label className="font-body text-sm">Address of the posted listing<br /><input name="posted_url" type="url" inputMode="url" defaultValue={l.posted_url ?? ""} placeholder="https://" className={`${input} w-64 max-w-full`} /></label></Act>}
                {l.status === "posted" && <Act action="listing_act" label="End it" tone="plain" fields={{ what: "ended", id: l.id }} done="Ended." />}
              </div>
            </li>
          ))}
        </ul></Listed>
      )}
    </>
  );
}
