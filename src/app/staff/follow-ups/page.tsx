import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { canGet, emailTo, groupOf, GROUPS, moreWords, MOST, NIGHT, type FollowUps } from "@/features/staff/follow-ups";
import { Live } from "@/features/staff/Live";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { env } from "@/server/env";

export const metadata = { title: "Follow-ups" };
const box = "bg-white border border-brand-grey-dark p-5 mb-6 min-w-0", red = "inline-flex items-center h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs";

// Everybody who waits for us, in four groups (0237). Choose who, read the email each of them gets, then send with one press.
export default async function StaffFollowUps({ searchParams }: { searchParams: Promise<{ kind?: string; who?: string | string[] }> }) {
  const staff = await needStaff(), sp = await searchParams;
  const v = await read<FollowUps>(staff, "staff_read", "follow_ups");
  if (!v) return <PageHead title="Follow-ups" purpose="This page is for Sales, Support and Admins." />;
  const group = groupOf(sp.kind), chosen = new Set([sp.who ?? []].flat());
  if (group) {
    const [kind, title, what] = group, to = canGet(v, kind).filter((r) => chosen.has(r.ref));
    return (
      <>
        <p className="font-body text-sm mb-3"><Link href="/staff/follow-ups" className="underline">All follow-ups</Link></p>
        <PageHead title={title} purpose={what} />
        {to.length === 0 ? <p role="status" className="font-body">{chosen.size ? "Done. Who you chose has the email, or got an answer since." : "Nobody is chosen."} <Link href="/staff/follow-ups" className="underline">{chosen.size ? "See who still waits" : "Choose who gets the email"}</Link>.</p> : (
          <>
            <section className={box} aria-labelledby="send-h"><h2 id="send-h" className="text-xl mb-2">Read before you send</h2>
              <p className="font-body text-sm mb-3">{to.length === 1 ? "One person gets" : `${to.length} people each get`} the email below, once. Nothing has been sent yet.</p>
              {v.day ? <Act action="follow_ups_send" label={`Send to ${to.length} ${to.length === 1 ? "person" : "people"}`} fields={{ kind, refs: to.map((r) => r.ref).join(" ") }} /> : <p className="font-body text-sm font-semibold">{NIGHT}</p>}
            </section>
            <ul data-testid="follow-up-emails">{to.map((r) => { const m = emailTo(r, env.origin); return (
              <li key={r.ref} className={`${box} font-body text-sm break-words`}><p className="mb-2"><strong>To {r.name}</strong>, {r.email}</p><p className="font-semibold mb-2">{m.subject}</p><div className="flex flex-col gap-2 text-brand-black/80">{m.lines.map((x, i) => <p key={i}>{x}</p>)}</div></li>); })}</ul>
          </>)}
      </>);
  }
  return (
    <>
      <Live topics={["leads", "messages", "quotes"]} />
      <PageHead title="Follow-ups" purpose="Everybody who waits for us. At most one email a person in seven days." />
      {v.rows.length === 0 && <p role="status" className="font-body">Nobody waits. Every message, quote and call is dealt with.</p>}
      {moreWords(v) && <p role="status" className="font-body mb-4">{moreWords(v)}</p>}
      {GROUPS.map(([kind, title, what]) => { const rows = v.rows.filter((r) => r.kind === kind), can = new Set(canGet(v, kind).map((r) => r.ref)); return rows.length > 0 && (
        <section key={kind} className={box} aria-labelledby={`${kind}-h`}>
          <h2 id={`${kind}-h`} className="text-xl mb-2">{title}</h2><p className="font-body text-sm mb-3">{what}</p>
          <form action="/staff/follow-ups" className="font-body text-sm">
            <input type="hidden" name="kind" value={kind} />
            <ul>{rows.map((r) => (
              <li key={r.ref} className="border-t border-brand-grey-dark py-2 flex items-start gap-3">
                {can.has(r.ref) && <input type="checkbox" name="who" value={r.ref} defaultChecked aria-label={`Email ${r.name}`} className="w-5 h-5 mt-1 shrink-0" />}
                <span className="min-w-0 break-words"><Link href={r.url} className="underline font-semibold">{r.name}</Link> <span className="text-brand-black/70">{[r.number, `since ${when(r.since)}`].filter(Boolean).join(", ")}</span>
                  {r.about && <span className="block">{r.about}</span>}{r.skip && <span className="block font-semibold">{r.skip}</span>}</span>
              </li>))}</ul>
            {can.size > 0 ? <p className="pt-3"><button className={red}>See the emails</button></p> : <p className="pt-3">No email goes to this group now.</p>}
            {rows.length > can.size && can.size === MOST && <p className="pt-2">The first {MOST}. The others come after you sent these.</p>}
          </form>
        </section>); })}
    </>
  );
}
