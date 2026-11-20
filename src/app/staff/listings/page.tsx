import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";

export const metadata = { title: "Listings" };
interface Row { id: string; code: string; kind: string; channel: string; area: string; title: string; body: string; status: string; posted_url: string | null; created_at: string; posted_at: string | null; by: string | null; leads: number; won: number }
const KIND: Record<string, string> = { print_shop: "Print shops wanted", customer: "For customers" };
const input = "h-11 px-3 border border-brand-grey-dark bg-white";

// Listings on the marketplaces (print shop recruiting and customer listings). A draft is written from the area with a
// tracked link; staff post it by hand on the marketplace (none offers a way to post for us) and mark it posted here.
// Each listing shows the leads its link brought.
export default async function Listings() {
  const staff = await needStaff();
  const v = await read<{ rows: Row[]; shops: Array<{ province: string; active: number }> }>(staff, "staff_read", "listings");
  if (!v) return <PageHead title="Listings" purpose="This page is not available for your role." />;
  return (
    <>
      <PageHead title="Listings" purpose="Write a listing for an area, post it on the marketplace yourself, then mark it posted. The link in the text counts the leads it brings." />
      <p className="font-body text-sm mb-4">Active print shops: {v.shops.length ? v.shops.map((s) => `${s.province} ${s.active}`).join(", ") : "none yet"}. Recruit where there are few.</p>
      <section className="bg-white border border-brand-grey-dark p-4 mb-6" aria-label="New listing">
        <Act action="listing_act" label="Write a draft" fields={{ what: "draft" }} done="Draft written. Check it below.">
          <label className="font-body text-sm">For<br /><select name="kind" className={input}><option value="print_shop">Print shops wanted</option><option value="customer">Customers</option></select></label>
          <label className="font-body text-sm">Where it goes<br /><select name="channel" className={input}><option value="kijiji">Kijiji</option><option value="facebook">Facebook Marketplace</option><option value="linkedin">LinkedIn</option><option value="indeed">Indeed</option><option value="nextdoor">Nextdoor</option><option value="other">Other</option></select></label>
          <label className="font-body text-sm">City or area<br /><input name="area" required maxLength={80} className={input} /></label>
        </Act>
      </section>
      {v.rows.length === 0 ? <p className="font-body">No listing yet. Write the first draft above.</p> : (
        <ul className="flex flex-col gap-4" data-testid="listings">
          {v.rows.map((l) => (
            <li key={l.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0">
              <p className="flex flex-wrap items-center gap-2 mb-2"><Badge s={l.status === "posted" ? "ok" : l.status === "ended" ? "withdrawn" : "queued"}>{l.status === "posted" ? "Posted" : l.status === "ended" ? "Ended" : "Draft"}</Badge>
                <span>{KIND[l.kind]}, {l.channel}, {l.area}</span><span className="text-brand-black/70">{when(l.posted_at ?? l.created_at)}{l.by ? `, ${l.by}` : ""}</span><strong>{l.leads} {l.leads === 1 ? "lead" : "leads"}, {l.won} won</strong></p>
              {l.status === "draft" ? (
                <Act action="listing_act" label="Save" tone="plain" fields={{ what: "save", id: l.id }} done="Saved.">
                  <label className="font-body text-sm basis-full">Title<br /><input name="title" defaultValue={l.title} required maxLength={120} className={`${input} w-full`} /></label>
                  <label className="font-body text-sm basis-full">Text<br /><textarea name="body" defaultValue={l.body} required rows={8} className="w-full p-3 border border-brand-grey-dark bg-white" /></label>
                </Act>
              ) : <><h2 className="font-semibold mb-1">{l.title}</h2><p className="whitespace-pre-line text-sm break-words">{l.body}</p></>}
              <div className="flex flex-wrap gap-3 mt-3">
                {l.status !== "ended" && <Act action="listing_act" label={l.status === "posted" ? "Update the address" : "Mark as posted"} fields={{ what: "posted", id: l.id }} done="Marked as posted.">
                  <label className="font-body text-sm">Address of the posted listing<br /><input name="posted_url" type="url" inputMode="url" defaultValue={l.posted_url ?? ""} placeholder="https://" className={`${input} w-64 max-w-full`} /></label></Act>}
                {l.status === "posted" && <Act action="listing_act" label="End it" tone="plain" fields={{ what: "ended", id: l.id }} done="Ended." />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
