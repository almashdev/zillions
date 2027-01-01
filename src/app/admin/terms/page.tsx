import { Act } from "@/features/staff/Act";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Terms updates" };
interface Row { audience: string; version: number; summary: string; published_at: string; accepted: number }
const WHO: Record<string, string> = { customer: "Customers", shop: "Print shops", partner: "Partners", investor: "Investors", staff: "Staff" };

// Admin: tell one kind of person that the terms changed. Each of them gets an email and, the next time they sign in,
// a pop-up with what changed and one button to agree. Every agreement is logged.
export default async function Terms() {
  const staff = await needStaff();
  const rows = await read<Row[]>(staff, "admin_read", "terms");
  if (!rows) return <PageHead title="Terms updates" purpose="This page is for Admin." />;
  return (
    <>
      <PageHead title="Terms updates" purpose="Change the terms page first, then publish the update here." />
      <section className="bg-white border border-brand-grey-dark p-4 mb-6" aria-label="Publish an update">
        <Act action="terms_publish" label="Publish the update" done="Published. The emails are on their way.">
          <label className="font-body text-sm">Who it is for<br /><select name="audience" className="h-11 px-3 border border-brand-grey-dark bg-white">{Object.entries(WHO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label className="font-body text-sm">They start on (optional)<br /><input type="date" name="effective_on" className="h-11 px-3 border border-brand-grey-dark bg-white" /></label>
          <label className="font-body text-sm basis-full">What changed, in a sentence or two<br /><textarea name="summary" required minLength={10} maxLength={600} rows={3} className="w-full p-3 border border-brand-grey-dark bg-white" /></label>
        </Act>
      </section>
      <Listed id="terms"><div role="region" aria-label="Versions" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="terms-versions">
          <caption className="sr-only">Published versions, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">For</th><th scope="col" className="p-3">Version</th><th scope="col" className="p-3">What changed</th><th scope="col" className="p-3">Published</th><th scope="col" className="p-3 text-right">Agreed</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={`${r.audience}${r.version}`} className="border-t border-brand-grey-dark align-top"><th data-l="For" scope="row" className="p-3 text-left">{WHO[r.audience]}</th><td data-l="Version" className="p-3">{r.version}</td><td data-l="What changed" className="p-3">{r.summary}</td><td data-l="Published" className="p-3">{when(r.published_at)}</td><td data-l="Agreed" className="p-3 text-right">{r.version === 1 ? "" : r.accepted}</td></tr>)}</tbody>
        </table>
      </div></Listed>
    </>
  );
}
