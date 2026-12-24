import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { PageHead } from "@/features/staff/kit";
import { needStaff, whenEnd } from "@/features/staff/need";
import { call } from "@/server/db";

export const metadata = { title: "Work chats" };
interface View { signed: boolean; tag: string; groups: Array<{ key: string; name: string; link: string | null; joined_at: string | null; tagged_at: string | null }> }

// The work chats step of onboarding: join each group for your role, set your member tag so everyone knows who is
// writing, and confirm both. The links are shown only after the staff agreement is signed.
export default async function WorkChats() {
  const staff = await needStaff();
  const v = await call<View>("staff_work_chats", staff.id);
  return (
    <>
      <PageHead title="Work chats" purpose="Join each group for your role, then set your member tag in it. Keep customer details out of the chats: they belong on the order." />
      {!v.signed && <p role="status" className="font-body bg-white border border-brand-grey-dark p-4 mb-6">Sign your <Link href="/staff/agreement" className="underline hover:text-brand-red">staff agreement</Link> first. The group links show after it.</p>}
      <p className="font-body mb-4">Your member tag: <strong data-testid="member-tag">{v.tag}</strong>. In WhatsApp: open the group, tap its name, then your own name, and set the tag.</p>
      {v.groups.length === 0 ? <p className="font-body">No group is set up for your role yet. An Admin adds them in Settings, work chats.</p> : (
        <ul className="grid gap-3 sm:grid-cols-2" data-mo-list>
          {v.groups.map((g) => (
            <li key={g.key} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0">
              <h2 className="font-subheading font-semibold uppercase tracking-wide mb-2">{g.name}</h2>
              {g.link ? <p className="mb-3"><a href={g.link} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-brand-red inline-flex items-center min-h-11">Open the group invite</a></p> : <p className="mb-3 text-brand-black/70">The link shows after the agreement is signed.</p>}
              {g.joined_at ? <p className="text-sm mb-2">Joined {whenEnd(g.joined_at)}</p> : g.link && <Act action="chat_confirm" label="I joined" tone="plain" fields={{ key: g.key, what: "joined" }} done="Noted." />}
              {g.joined_at && (g.tagged_at ? <p className="text-sm">Tag set {whenEnd(g.tagged_at)}</p> : <Act action="chat_confirm" label="My tag is set" fields={{ key: g.key, what: "tagged" }} done="Thank you." />)}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
