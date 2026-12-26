import Link from "next/link";
import { readIssues } from "@almash/kit/data-checks";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, whenEnd } from "@/features/staff/need";
import { AnswerForms, RemindAct, type CheckSubject } from "@/features/staff/DataChecks";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Data checks" };
interface Row { id: string; name?: string; number?: string; issues: unknown; reminded_at: string | null }
interface View { shops: Row[]; orders: Row[]; customers: Row[] }

function Rows({ rows, subject, href, empty, testid }: { rows: Row[]; subject: CheckSubject; href: (r: Row) => string | null; empty: string; testid: string }) {
  if (rows.length === 0) return <p className="font-body mb-8">{empty}</p>;
  return (
    <Listed id={testid} filters={["Kind"]} by={rows.map((r) => ({ Name: r.number ?? r.name ?? "", Kind: readIssues(r.issues).some((i) => i.severity === "blocking") ? "Must fix" : "Check" }))}><ul className="flex flex-col gap-3 mb-8" data-testid={testid}>{rows.map((r) => {
      const link = href(r); const title = r.number ?? r.name ?? "";
      return (
        <li key={r.id} className="bg-white border border-brand-grey-dark p-4 font-body min-w-0">
          {link ? <Link href={link} className="underline font-semibold">{title}</Link> : <p className="font-semibold">{title}</p>}
          <ul className="text-sm flex flex-col gap-3 mt-2">{readIssues(r.issues).map((i) => (
            <li key={i.key} data-check={i.key}><span className={i.severity === "blocking" ? "text-brand-red font-semibold" : "font-semibold"}>{i.severity === "blocking" ? "Must fix: " : "Check: "}</span>{i.message} {i.fix}
              {i.severity !== "blocking" ? <div className="mt-2"><AnswerForms issue={i} subjectId={r.id} /></div> : null}</li>))}</ul>
          <div className="mt-3 flex flex-wrap items-end gap-3"><RemindAct subject={subject} id={r.id} />{r.reminded_at ? <p className="text-sm">Last reminder {whenEnd(r.reminded_at)}</p> : null}</div>
        </li>);
    })}</ul></Listed>);
}

// Records with something missing or wrong (REQ-029): a print shop without its agreement or payout details, a payout
// name that is not the shop's, a postal code that is not in the province, an order that would ship to a mismatched
// address, a customer phone that cannot be reached. Warnings can be put off or marked correct with the reason; staff
// email a reminder at most once a day. The shop and the customer see the same list in their portal.
export default async function DataChecks() {
  const staff = await needStaff();
  const v = await read<View>(staff, "staff_read", "data_checks");
  if (!v) return <PageHead title="Data checks" purpose="This page is not available for your role." />;
  return (
    <>
      <PageHead title="Data checks" purpose="Must fix stops the work. Fix an address with the customer before the order ships." />
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Orders</h2>
      <Rows rows={v.orders} subject="order" href={(r) => `/staff/orders/${r.id}`} empty="Every open order checks out." testid="check-orders" />
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Customers</h2>
      <Rows rows={v.customers ?? []} subject="customer" href={() => null} empty="Every customer with an open order checks out." testid="check-customers" />
      <h2 className="font-subheading font-semibold uppercase tracking-wide mb-3">Print shops</h2>
      <Rows rows={v.shops} subject="shop" href={(r) => `/staff/print-shops/${r.id}`} empty="Every print shop checks out." testid="check-shops" />
    </>
  );
}
