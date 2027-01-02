import { longDay } from "@/lib/clock";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { TextBox } from "@/features/staff/TextBox";
import { Badge } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import type { StaffQuote } from "@/server/quotes";
import { CallHelper } from "@/features/staff/CallHelper";
import { ANSWER, askedRows, canAnswer, kindWords, phoneWords, callFirst, wasCalled, turnWords, answeringWords, phoneHidden, unfinishedWords, type Lead, type Replies } from "@/features/staff/leads";
import { HEAT_WORD } from "@/features/staff/today";
import { Answering } from "@/features/staff/Answering";
import { CallButton } from "@/features/staff/CallButton";
import { ShowNumber } from "@/features/staff/ShowNumber";
import { Calls } from "@/features/staff/Calls";
import { LeadEmailBox } from "@almash/kit/ui/lead-email-box";
import "@almash/kit/ui/lead-email.css";
import { MeetingCard } from "@/features/meetings/MeetingCard";
import { addLeadAddress, emailLead } from "@/server/staff-actions";

export const metadata = { title: "Lead" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

export default async function StaffLead({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const [l, team, replies] = /^[0-9a-f-]{36}$/.test(id) ? await Promise.all([read<Lead>(staff, "staff_read", "lead", { id }), read<Array<{ id: string; name: string; active: boolean }>>(staff, "staff_read", "staff"), read<Replies>(staff, "staff_read", "replies")]) : [null, null, null];
  if (!l) notFound();
  const quotes = (await read<{ rows: StaffQuote[] }>(staff, "staff_read", "quotes", { lead: l.id }))?.rows ?? [];
  const openQuote = quotes.find((q) => q.status === "draft" || q.status === "sent");
  const mayQuote = ["admin", "sales", "support"].includes(staff.role);
  const detail = askedRows(l.detail), open = l.status === "new" || l.status === "contacted", mine = l.owner_id === staff.id;
  const mayCall = !!l.phone && (staff.role !== "sales" || mine); // Sales call the leads they own; the database checks it again
  const turn = turnWords(l, staff.id), busy = answeringWords(l);
  return (
    <>
      <Live topics={["leads", "meetings"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/leads" className="underline">All leads</Link></p>
      <p className="label-red mb-1">{kindWords(l)}, {l.status}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">{l.name ?? "Lead"}</h1>
      <p className="font-body text-sm mb-1 break-words">{[l.email, phoneWords(l.phone)].filter(Boolean).join(", ")}</p>
      {phoneHidden(l.phone) && mayCall && <div className="mb-3"><ShowNumber of={{ id: l.id }} /></div>}
      <p className="font-body text-sm mb-4 text-brand-black/80" data-testid="lead-source">Received {when(l.created_at)} from <strong>{l.source_label ?? "a source not recorded"}</strong>{l.source_detail?.campaign ? `, ${l.source_detail.campaign}` : ""}{l.source_detail?.term ? `, searched "${l.source_detail.term}"` : ""}{l.source_detail?.landing ? `, first page ${l.source_detail.landing}` : ""}</p>
      {open && <p className="font-body bg-white border border-brand-grey-dark border-l-4 border-l-brand-red p-4 mb-6" data-testid="lead-heat"><strong>{HEAT_WORD[l.heat.level]}.</strong> {l.heat.why.length ? `${l.heat.why.join(". ")}.` : "Nothing waits on this lead today."} {l.next_on ? `Follow up on ${longDay(l.next_on)}.` : ""} {l.owner_name ? `Owner: ${mine ? "you" : l.owner_name}.` : <span className="text-brand-red font-semibold">No owner yet.</span>}</p>}
      {turn && open && <div className="font-body bg-white border border-brand-grey-dark p-4 mb-6" data-testid="lead-turn"><p>{turn}</p>{l.held?.mine && <div className="mt-3"><Act action="lead_pass" label="Pass it on" tone="plain" fields={{ id: l.id }} done="Passed on." /></div>}</div>}
      {busy && open && <div className="font-body bg-white border border-brand-grey-dark border-l-4 border-l-brand-red p-4 mb-6" data-testid="lead-answering"><p>{busy}</p>{["admin", "support"].includes(staff.role) && <div className="mt-3"><Act action="lead_answering" label="Answer it myself" tone="plain" fields={{ id: l.id, take: "yes" }} done="You answer it now." /></div>}</div>}
      {open && mayQuote && <Answering id={l.id} />}
      {l.unfinished && open && <p className="font-body bg-white border border-brand-grey-dark p-4 mb-6" data-testid="lead-unfinished">{unfinishedWords(l.unfinished, l.typed?.[0]?.about)}</p>}
      {l.repeat_of && l.status !== "merged" && (
        <div className="bg-white border border-brand-grey-dark border-l-4 border-l-brand-red p-4 mb-6 font-body" data-testid="lead-repeat">
          <p className="mb-2">This person already has an open lead: <Link href={`/staff/leads/${l.repeat_of}`} className="underline">{l.repeat_of_name ?? "open the first lead"}</Link>. Merge this request into it so one person follows up.</p>
          <Act action="lead_merge" label="Merge into the first lead" fields={{ id: l.id }} done="Merged. Open the first lead to carry on." />
        </div>
      )}
      {l.status === "merged" && l.repeat_of && <p className="font-body mb-6" role="status">This request was merged into <Link href={`/staff/leads/${l.repeat_of}`} className="underline">{l.repeat_of_name ?? "another lead"}</Link>.</p>}
      {(l.repeats?.length ?? 0) > 0 && <p className="font-body text-sm mb-6">Repeat requests waiting to be merged: {l.repeats!.map((r, i) => <span key={r.id}>{i > 0 ? ", " : ""}<Link href={`/staff/leads/${r.id}`} className="underline">{when(r.at)}</Link></span>)}.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          {(l.message || detail.length > 0) && <section className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl mb-3">What they asked for</h2>
            {l.message && <p className="font-body whitespace-pre-line mb-4 break-words">{l.message}</p>}
            <dl className="font-body text-sm grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">{detail.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-brand-grey-dark py-1"><dt>{k}</dt><dd className="text-right break-words min-w-0">{v}</dd></div>)}</dl>
          </section>}
          {l.phone && open && replies && <CallHelper id={l.id} kind={l.kind} scripts={replies.scripts} call={mayCall ? <CallButton of={{ id: l.id }} /> : <p className="font-body text-sm">Take the lead to call.</p>} />}
          <section className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl mb-3">Notes</h2>
            <Act action="lead_note" label="Add note" tone="plain" fields={{ id: l.id }} done="Note added."><label className="font-body text-sm basis-full">Note<br /><textarea name="note" required className={`${input} w-full h-20 py-2`} maxLength={2000} /></label></Act>
            <ol className="mt-4 flex flex-col gap-2 font-body text-sm">{(l.notes ?? []).map((n, i) => <li key={i} className="border-t border-brand-grey-dark pt-2 break-words"><span className="text-brand-black/70">{when(n.at)}{n.by ? `, ${n.by}` : ""}</span><br />{n.note}</li>)}</ol>
          </section>
        </div>
        <aside className="flex flex-col gap-6 min-w-0">
          {l.status !== "merged" && <section className="bg-white border border-brand-grey-dark p-5 flex flex-col gap-3">
            <h2 className="text-xl">Owner and status</h2>
            {/* once taken the button goes away, so the answer is the page itself (the Act's own message would vanish with it) */}
            {mine ? <p role="status" className="font-body text-sm text-green-800">The lead is yours.</p> : <Act action="lead_assign" label="Take this lead" fields={{ id: l.id, owner: "me" }} done="The lead is yours." />}
            {/* Sales take a lead themselves; only the other roles hand one to someone (the database refuses it too) */}
            {staff.role !== "sales" && <Act action="lead_assign" label="Assign" tone="plain" fields={{ id: l.id }} done="Owner changed.">
              <label className="font-body text-sm">Assign to<br /><select name="owner" className={input} defaultValue={l.owner_id ?? ""}><option value="">Nobody</option>{(team ?? []).filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            </Act>}
            <Act action="lead_status" label="Set status" tone="plain" fields={{ id: l.id }} done="Status changed.">
              <label className="font-body text-sm">Status<br /><select name="status" className={input} defaultValue={l.status}>{["new", "contacted", "won", "lost", "spam"].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            </Act>
          </section>}
          <section className="bg-white border border-brand-grey-dark p-5">
            <h2 className="text-xl mb-3">Quotes</h2>
            {quotes.length === 0 ? <p className="font-body text-sm mb-3">No quote yet.</p> : (
              <ul className="flex flex-col gap-2 font-body text-sm mb-3">{quotes.map((q) => <li key={q.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-grey-dark pt-2"><Link href={`/staff/quotes/${q.id}`} className="underline font-semibold">{q.number}</Link><span>{cad(q.subtotal_cents - q.discount_cents)}</span><Badge s={q.status} /></li>)}</ul>
            )}
            {mayQuote && !openQuote && l.email && <Link data-bm="sm" href={`/staff/quotes/new?lead=${l.id}`} className="inline-flex items-center h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">Make a quote</Link>}
            {mayQuote && !l.email && <p className="font-body text-sm">Add their email address to send a quote.</p>}
          </section>
          {mayQuote && <section data-answers className="bg-white border border-brand-grey-dark p-5"><h2 className="text-xl mb-3">Email</h2>{l.phone && open && !wasCalled(l.notes) && <p className="font-body text-sm text-brand-black/70 mb-3" data-testid="call-first">{callFirst(l.phone)}</p>}<LeadEmailBox to={l.email} add={addLeadAddress.bind(null, l.id)} send={emailLead.bind(null, l.id)} signature={staff.name.split(" ")[0]} /></section>}
          {mayQuote && canAnswer(l) && <section data-answers className="bg-white border border-brand-grey-dark p-5 flex flex-col gap-4" data-testid="lead-answer"><h2 className="text-xl">Answer the request</h2>
            <Act action="lead_answer" label="Ask for details" tone="plain" fields={{ id: l.id, do: "needs_info" }} done="Sent. Their reply comes in as an email."><label className="font-body text-sm basis-full">{ANSWER.ask}<br /><textarea name="words" required minLength={10} maxLength={1000} className={`${input} w-full h-20 py-2`} /></label><label className="font-body text-sm">{ANSWER.by}<br /><input type="date" name="reply_by" className={input} /></label></Act>
            <Act action="lead_answer" label="Decline" tone="plain" ask={ANSWER.sure} fields={{ id: l.id, do: "decline" }} done="Declined. They have the reason by email."><label className="font-body text-sm basis-full">{ANSWER.why}<br /><textarea name="words" required minLength={10} maxLength={1000} className={`${input} w-full h-20 py-2`} /></label></Act>
          </section>}
          {mayQuote && open && l.email && <MeetingCard staff={staff} about={{ lead_id: l.id }} topic={l.kind === "quote" ? "Your quote" : "Your question"} />}
          <div data-answers><TextBox staff={staff} kind="lead" id={l.id} hasPhone={!!l.phone} name={l.name} replies={replies} /></div>
          {mayCall && <Calls staff={staff} of={{ id: l.id }} />}
        </aside>
      </div>
    </>
  );
}
