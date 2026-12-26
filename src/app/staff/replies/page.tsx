import { Act } from "@/features/staff/Act";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import type { Replies, Reply } from "@/features/staff/leads";
import { Listed } from "@/features/staff/Listed";

export const metadata = { title: "Saved replies" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";
const ABOUT: Record<string, string> = { any: "Leads and orders", lead: "Leads", order: "Orders" };

function Form({ r }: { r?: Reply }) {
  return (
    <Act action="reply_do" label="Save" tone={r ? "plain" : "red"} fields={{ do: "save", ...(r ? { id: r.id } : {}) }} done="Saved.">
      <label className="font-body text-sm grow basis-56">Short name<br /><input name="title" defaultValue={r?.title} required minLength={2} maxLength={80} className={input} /></label>
      <label className="font-body text-sm basis-44">Offered on<br /><select name="about" defaultValue={r?.about ?? "any"} className={input}>{Object.entries(ABOUT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
      <label className="font-body text-sm basis-full">Text<br /><textarea name="body" defaultValue={r?.body} required minLength={5} maxLength={480} className={`${input} h-24 py-2`} /></label>
    </Act>
  );
}

// The texts staff send again and again. They show above the message box on a lead and on an order.
export default async function SavedReplies() {
  const staff = await needStaff();
  const v = ["admin", "sales", "support", "production"].includes(staff.role) ? await read<Replies>(staff, "staff_read", "replies") : null;
  if (!v) return <PageHead title="Saved replies" purpose="This page is not available for your role." />;
  return (
    <>
      <PageHead title="Saved replies" purpose="Shown above the message box. {name} is the first name, {number} the order number." />
      <details className="bg-white border border-brand-grey-dark px-4 py-1 mb-6"><summary className="font-subheading font-semibold">Add a reply</summary><div className="pb-4"><Form key={v.replies.length} /></div></details>
      {v.replies.length === 0 ? <p className="adm-empty">No saved reply yet.</p> : <Listed id="replies" filters={["Offered on"]} by={v.replies.map((r) => ({ Name: r.title, "Offered on": ABOUT[r.about] ?? r.about }))}><ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark" data-testid="replies">{v.replies.map((r) => (
        <li key={r.id} className="p-4 min-w-0 font-body text-sm">
          <p><strong className="text-base">{r.title}</strong> <span className="text-brand-black/70">{ABOUT[r.about]}</span></p><p className="break-words">{r.body}</p>
          <details><summary>Change</summary><div className="pb-3 flex flex-col gap-3"><Form r={r} /><Act action="reply_do" label="Remove" tone="plain" fields={{ do: "remove", id: r.id }} done="Removed." /></div></details>
        </li>))}</ul></Listed>}
    </>
  );
}
