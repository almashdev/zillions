import { count } from "@/lib/count";
import { stop } from '@almash/kit/time';
import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { FileForm } from "@/features/staff/FileForm";
import { Live } from "@/features/staff/Live";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { companyDocumentFile } from "@/server/company-documents-actions";

export const metadata = { title: "Company documents" };
export const dynamic = "force-dynamic";
const KINDS: Array<[string, string]> = [["articles", "Articles of incorporation"], ["insurance", "Insurance"], ["lease", "Lease"], ["agreement", "Agreement"], ["licence", "Licence or permit"], ["tax", "Tax"], ["other", "Other"]];
interface Doc { id: string; kind: string; title: string; notes: string | null; expires_on: string | null; archived: boolean; version: number; days_left: number | null;
  current: { id: string; size_bytes: number; created_at: string; note: string | null } | null; history: Array<{ id: string; version: number; created_at: string; note: string | null }> }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// The company's own papers: each document keeps every version it ever had. A document with an end date reminds the
// Admins 30 and 7 days before, and on the day.
export default async function AdminCompanyDocuments() {
  const staff = await needStaff();
  const d = await read<{ rows: Doc[] }>(staff, "admin_read", "company_documents");
  if (!d) return <p className="font-body">Company documents are for administrators.</p>;
  const label = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? k;
  const ending = d.rows.filter((r) => !r.archived && r.days_left !== null && r.days_left <= 30);
  return (
    <>
      <Live topics={["company_documents"]} />
      <PageHead title="Company documents" kicker="Admin" purpose="Add a new version of a document: the old ones stay in its history." />
      {ending.length > 0 && <p role="status" className="font-body mb-4 border border-brand-red p-4">{ending.length === 1 ? "One document ends" : `${ending.length} documents end`} within 30 days: {ending.map((r) => r.title).join(", ")}.</p>}
      <Card title="Add a document">
        <Act action="company_document_save" label="Add document" done="Added. Now add its file." >
          <label>Title<br /><input name="title" required minLength={3} maxLength={120} className={`${input} w-64`} /></label>
          <label>Kind<br /><select name="kind" className={`${input} w-56`}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Ends on (optional)<br /><input name="expires_on" type="date" className={input} /></label>
          <label>Notes (optional)<br /><input name="notes" maxLength={2000} className={`${input} w-64`} /></label>
        </Act>
      </Card>
      {d.rows.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4 mt-4">No company documents yet.</p> : (
        <Listed id="company-documents" filters={["Kind", "Status"]} by={d.rows.map((r) => ({ Title: r.title, Kind: label(r.kind), Status: r.archived ? "Archived" : "In use" }))}><ul className="flex flex-col gap-3 mt-4">
          {d.rows.map((r) => (
            <li key={r.id} className="bg-white border border-brand-grey-dark p-4 flex flex-col gap-3">
              <p className="font-subheading font-semibold">{r.title} <span className="font-normal text-sm">({label(r.kind)})</span> {r.archived && <Badge s="archived" />}</p>
              <p className="font-body text-sm">{r.version === 0 ? "No file yet." : <>Version {r.version}, added {r.current ? stop(when(r.current.created_at)) : "."} <Link href={`/admin/company-documents/file/${r.current?.id}`} className="underline">Download</Link></>}
                {r.expires_on && <> Ends {longDay(r.expires_on)}{r.days_left !== null && r.days_left <= 30 ? <strong className="text-brand-red">{r.days_left < 0 ? ` (ended ${count(-r.days_left, "day")} ago)` : r.days_left === 0 ? " (today)" : ` (${count(r.days_left, "day")} left)`}</strong> : null}.</>}
                {r.notes && <> {r.notes}</>}</p>
              {!r.archived && <FileForm run={companyDocumentFile} label="Add as new version" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" fields={{ document: r.id }} />}
              {r.history.length > 1 && <details className="font-body text-sm"><summary className="cursor-pointer">Earlier versions ({r.history.length - 1})</summary>
                <ul className="mt-2 flex flex-col gap-1">{r.history.slice(1).map((h) => <li key={h.id}>Version {h.version}, {when(h.created_at)}{h.note ? `: ${h.note}` : ""}. <Link href={`/admin/company-documents/file/${h.id}`} className="underline">Download</Link></li>)}</ul></details>}
              <Act action="company_document_save" label="Save details" tone="plain" done="Saved." fields={{ id: r.id, archived: String(r.archived) }}>
                <label>Title<br /><input name="title" required minLength={3} maxLength={120} defaultValue={r.title} className={`${input} w-56`} /></label>
                <label>Kind<br /><select name="kind" defaultValue={r.kind} className={`${input} w-48`}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label>Ends on<br /><input name="expires_on" type="date" defaultValue={r.expires_on ?? ""} className={input} /></label>
                <label>Notes<br /><input name="notes" maxLength={2000} defaultValue={r.notes ?? ""} className={`${input} w-56`} /></label>
              </Act>
              <Act action="company_document_save" label={r.archived ? "Bring back" : "Archive"} tone="plain" done={r.archived ? "Brought back." : "Archived."}
                fields={{ id: r.id, title: r.title, kind: r.kind, expires_on: r.expires_on ?? "", notes: r.notes ?? "", archived: String(!r.archived) }} />
            </li>))}
        </ul></Listed>
      )}
    </>
  );
}
