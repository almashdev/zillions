import { needStaff, read, when } from "@/features/staff/need";
import { PageHead } from "@/features/staff/kit";
import { auditWho, auditWords } from "@/features/staff/audit-words";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Audit log" };

export default async function Audit({ searchParams }: { searchParams: Promise<{ actor?: string }> }) {
  const staff = await needStaff();
  const actor = (await searchParams).actor;
  const rows = await read<Array<{ at: string; actor: string; action: string; subject: string | null }>>(staff, "admin_read", "audit", { actor: actor && /^[0-9a-f-]{36}$/.test(actor) ? actor : "" });
  if (!rows) return <p className="font-body">The audit log is for administrators.</p>;
  return (
    <>
      <PageHead title="Audit log" kicker="Admin" purpose="Every sensitive change and sign-in, newest first. It cannot be edited." />
      <Listed id="audit" filters={["Who"]}><div role="region" aria-label="Audit log" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm">
          <caption className="sr-only">Sensitive changes, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">When</th><th scope="col" className="p-3">Who</th><th scope="col" className="p-3">What</th><th scope="col" className="p-3">On</th></tr></thead>
          <tbody>{rows.map((r, i) => { const w = auditWords(r.action, r.subject); return <tr key={i} className="border-t border-brand-grey-dark"><td data-l="When" className="p-3">{when(r.at)}</td><td data-l="Who" className="p-3">{auditWho(r.actor)}</td><td data-l="What" className="p-3">{w.what}</td><td data-l="On" className="p-3 break-words">{w.on}{r.subject && !w.on && r.subject !== r.action && /-/.test(r.subject) ? <span className="text-brand-black/60" title={r.subject}>{r.subject.slice(0, 8)}</span> : null}</td></tr>; })}</tbody>
        </table>
      </div></Listed>
    </>
  );
}
