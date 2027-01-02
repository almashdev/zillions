import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { ProspectForm } from "@/features/staff/ProspectForm";
import { LAW, MAIL_STATE, PROSPECT_STATUS, PROSPECT_TONE, type Prospect } from "@/features/staff/prospects";
import { METHOD } from "@/features/shop/labels";

export const metadata = { title: "Print shop to write to" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";

// One print shop we would like to work with: write, read the preview, send that text. Once, and one follow-up at most.
export default async function ProspectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const x = /^[0-9a-f-]{36}$/.test(id) ? await read<Prospect>(staff, "staff_read", "prospect", { id }) : null;
  if (!x) notFound();
  const draft = x.subject !== null && x.body !== null, closed = ["applied", "joined", "stopped", "not_a_fit"].includes(x.status);
  return (
    <>
      <Live topics={["prospects"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/prospects" className="underline">All print shops to write to</Link></p>
      <h1 className="font-display text-4xl tracking-widest mb-2 break-words">{x.name}</h1>
      <p className="font-body text-sm mb-6 flex flex-wrap items-center gap-3"><Badge s={PROSPECT_TONE[x.status]}>{PROSPECT_STATUS[x.status]}</Badge>{x.why && <span>{x.why}</span>}{x.shop_id && <Link href={`/staff/print-shops/${x.shop_id}`} className="underline">Open the print shop</Link>}</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          <Card title={x.next.n === 2 ? "One follow-up" : x.next.n === 1 ? "Write to them" : "Email"} testId="prospect-write">
            {x.next.n === null ? <p className="font-body">{x.next.why}</p> : <>
              <p className="font-body text-sm mb-3">{LAW}</p>
              <Act key={x.seal ?? "t"} action="prospect_act" label={draft ? "Change the preview" : "See how it reads"} tone={draft ? "plain" : "red"} fields={{ do: "draft", id: x.id }} done="Read it below.">
                <label className="font-body text-sm basis-full">Subject<br /><input name="subject" required minLength={5} maxLength={150} defaultValue={x.subject ?? x.template?.subject} className={input} /></label>
                <label className="font-body text-sm basis-full">Email<br /><textarea name="body" required minLength={40} maxLength={4000} rows={14} defaultValue={x.body ?? x.template?.body} className={`${input} h-auto py-2 text-base`} /></label>
              </Act>
              {draft && <section aria-labelledby="preview-h" className="mt-6" data-testid="prospect-preview">
                <h3 id="preview-h" className="font-body font-bold mb-2">This is what {x.name} gets</h3>
                <div className="border border-brand-grey-dark p-4 font-body text-sm flex flex-col gap-2 mb-4 break-words"><p><strong>To:</strong> {x.email}</p><p><strong>Subject:</strong> {x.subject}</p><p className="whitespace-pre-line border-t border-brand-grey-dark pt-3">{x.body}</p>
                  <p className="border-t border-brand-grey-dark pt-3 text-brand-black/70">{x.mailing_address}. Unsubscribe with one tap.</p></div>
                <Act action="prospect_act" label={x.next.n === 2 ? "Send the follow-up" : "Send this email"} fields={{ do: "send", id: x.id, seal: x.seal ?? "" }} done="On its way." ask={`Send this to ${x.name} now?`} />
              </section>}</>}
          </Card>
          {x.messages.length > 0 && <Card title="Sent"><ul className="font-body text-sm flex flex-col gap-4">{x.messages.map((m) => <li key={m.n} className="border-t border-brand-grey-dark pt-3 break-words"><p><strong>{m.subject}</strong></p><p className="text-brand-black/70 mb-2">{when(m.at)}{m.by ? `, ${m.by}` : ""}: {MAIL_STATE[m.state] ?? m.state}</p><p className="whitespace-pre-line">{m.body}</p></li>)}</ul></Card>}
          <Card title="Details"><ProspectForm key={x.status} x={x} /></Card>
        </div>
        <aside className="flex flex-col gap-6 min-w-0">
          <Card title="At a glance"><Kv rows={[["Email", x.email], ["Found on", <a key="s" href={x.email_source} target="_blank" rel="noopener noreferrer" className="underline break-all">{x.email_source}</a>], ["Phone", x.phone], ["Where", [x.city, x.province].filter(Boolean).join(", ")], ["Prints with", x.methods.map((m) => METHOD[m] ?? m).join(", ")], ["Added by", x.added_by]]} /></Card>
          {(!closed || x.status === "not_a_fit") && <Card title="What came of it"><div className="flex flex-col gap-4">
            {["new", "written", "followed_up"].includes(x.status) && <Act action="prospect_act" label="They answered" tone="plain" fields={{ do: "answered", id: x.id }} done="Saved." />}
            {x.status === "not_a_fit" ? <Act action="prospect_act" label="Open it again" tone="plain" fields={{ do: "open", id: x.id }} done="Open again." /> : <Act action="prospect_act" label="Close it" tone="plain" fields={{ do: "close", id: x.id }} done="Closed.">
              <label className="font-body text-sm basis-full">Why (optional)<br /><input name="why" maxLength={300} autoComplete="off" className={input} /></label>
              <label className="font-body text-sm basis-full flex items-center gap-3 min-h-11"><input type="checkbox" name="stop" className="w-5 h-5" />They asked us to stop: no email to them any more</label></Act>}
          </div></Card>}
        </aside>
      </div>
    </>
  );
}
