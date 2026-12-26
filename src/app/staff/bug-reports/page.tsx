import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from "@almash/kit/bug-report";
import { Badge, Card, Kv, PageHead } from "@/features/staff/kit";
import { Listed } from "@/features/staff/Listed";
import { call } from "@/server/db";
import { currentStaff } from "@/server/session";

export const metadata = { title: "Bug reports", robots: { index: false, follow: false } };
type Log = { at: string; kind: string; msg: string; url?: string; status?: number };
type Row = { id: string; number: string; status: keyof typeof BUG_STATUS_LABEL; severity: keyof typeof BUG_SEVERITY_LABEL; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null };
const when = (s: string) => new Date(s).toLocaleString("en-CA", { timeZone: "America/Toronto", dateStyle: "medium", timeStyle: "short" });

// Report a bug (0060, as the Almash site's staff portal has it): an Admin sees every report and sets its status (the hub's
// Admin inbox lists the new ones too); staff see their own. ?id= opens one.
export default async function BugReports({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  const staff = await currentStaff();
  if (!staff) redirect("/sso/start?next=/staff/bug-reports");
  const admin = staff.role === "admin";
  if (sp.id) {
    if (!/^[0-9a-f-]{36}$/.test(sp.id)) notFound();
    const b = await call<Row>("bug_reports_read", staff.id, { id: sp.id }).catch(() => null);
    if (!b) notFound();
    async function save(fd: FormData) {
      "use server";
      const st = await currentStaff();
      if (!st) return;
      await call("bug_report_update", st.id, { id: String(fd.get("id")), status: String(fd.get("status")), note: String(fd.get("note") ?? ""), fixed_in: String(fd.get("fixed_in") ?? "") });
      revalidatePath("/staff/bug-reports");
    }
    return (
      <>
        <p className="font-body text-sm mb-3"><Link href="/staff/bug-reports" className="underline">All bug reports</Link></p>
        <PageHead title={`${b.number}`} purpose={`${BUG_SEVERITY_LABEL[b.severity]}, from ${b.reporter?.name ?? "staff"}, ${when(b.created_at)}, on ${b.page_path}`}><Badge s={b.status}>{BUG_STATUS_LABEL[b.status]}</Badge></PageHead>
        <Card title="What happened">
          <p className="font-body whitespace-pre-wrap break-words">{b.happened}</p>
          <Kv rows={[["Expected", b.expected ?? null], ["Steps", b.steps ? <span className="whitespace-pre-wrap">{b.steps}</span> : null], ["Fixed in", b.fixed_in ?? null]]} />
          {b.screenshots?.length ? <div className="flex flex-wrap gap-3 mt-3">{b.screenshots.map((_, n) => (
            <a key={n} href={`/api/bug-report?id=${b.id}&n=${n}`} target="_blank" rel="noreferrer"><img src={`/api/bug-report?id=${b.id}&n=${n}`} alt={`Picture ${n + 1} of ${b.number}`} loading="lazy" className="max-w-[16rem] max-h-48 border border-brand-grey-dark object-contain" /></a>))}</div> : null}
        </Card>
        <Card title="Last errors in the browser">
          {b.client_logs?.length ? <div className="overflow-x-auto"><table className="text-sm"><tbody>{b.client_logs.map((l, i) => <tr key={i}><td className="pr-3 whitespace-nowrap">{when(l.at)}</td><td className="pr-3">{l.kind}{l.status ? ` ${l.status}` : ""}</td><td className="break-words">{l.msg}</td></tr>)}</tbody></table></div> : <p className="font-body text-sm">None were recorded.</p>}
        </Card>
        <Card title="Browser"><pre className="text-xs whitespace-pre-wrap break-words">{JSON.stringify(b.context ?? {}, null, 2)}</pre></Card>
        {admin ? <Card title="Triage">
          <form action={save} className="flex flex-col gap-3 max-w-xl font-body">
            <input type="hidden" name="id" value={b.id} />
            <label className="flex flex-col gap-1">Status <select name="status" defaultValue={b.status} className="border border-brand-grey-dark p-2" data-guide="bug-report-status">{Object.entries(BUG_STATUS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label className="flex flex-col gap-1">Notes <textarea name="note" defaultValue={b.admin_notes ?? ""} maxLength={8000} className="border border-brand-grey-dark p-2" /></label>
            <label className="flex flex-col gap-1">Fixed in <input name="fixed_in" maxLength={40} defaultValue={b.fixed_in ?? ""} className="border border-brand-grey-dark p-2" /></label>
            <button data-bm="sm" type="submit" className="self-start h-11 px-4 font-subheading font-semibold uppercase tracking-widest text-xs bg-brand-red text-white hover:bg-brand-red-dark transition-colors duration-200" data-guide="bug-report-save">Save</button>
          </form>
        </Card> : null}
      </>
    );
  }
  const r = await call<{ reports: Row[] }>("bug_reports_read", staff.id, {});
  return (
    <>
      <PageHead title="Bug reports" purpose={admin ? "Everything staff sent with Report a bug, newest first. New ones are in the Almash hub inbox too." : "The bugs you reported, newest first, and where each one stands."} />
      {r.reports.length ? <Listed id="bug-reports"><div className="overflow-x-auto bg-white border border-brand-grey-dark"><table className="w-full text-sm font-body"><thead><tr className="text-left"><th className="p-2">Report</th><th className="p-2">How bad</th><th className="p-2">What happened</th><th className="p-2">Status</th><th className="p-2">Sent</th></tr></thead><tbody>
        {r.reports.map((b) => <tr key={b.id} className="border-t border-brand-grey-dark"><td data-l="Report" className="p-2"><Link href={`/staff/bug-reports?id=${b.id}`} className="underline" data-guide="bug-report-row">{b.number}</Link></td><td data-l="How bad" className="p-2">{BUG_SEVERITY_LABEL[b.severity]}</td><td data-l="What happened" className="p-2 break-words">{b.happened}</td><td data-l="Status" className="p-2"><Badge s={b.status}>{BUG_STATUS_LABEL[b.status]}</Badge></td><td data-l="Sent" className="p-2 whitespace-nowrap">{when(b.created_at)}</td></tr>)}
      </tbody></table></div></Listed> : <p className="font-body">No bug reports yet.</p>}
    </>
  );
}
