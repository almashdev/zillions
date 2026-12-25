import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { ActionForm } from "@/features/investors/ActionForm";
import { investorSaveAction } from "@/server/investor-actions";
import { dueOn, STATUS, type Investment, type InvestorSettings } from "@/server/investors";
import { longMonth } from "@/lib/clock";

export const metadata = { title: "Investors" };
export const dynamic = "force-dynamic";
interface Row { id: string; name: string; email: string; status: string; investments: Investment[] }
interface View { on: boolean; settings: InvestorSettings; investors: Row[]; due: Array<{ investment_id: string; number: string; investor: string; investor_id: string; month: string; return_cents: number; payment_date: string | null }> }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// The investor register for Finance and Admin: each investor, their investments and the Returns due to pay. Behind the
// switch in Settings (investors.enabled), off until Zillions takes investors.
export default async function Investors() {
  const staff = await needStaff();
  if (!["admin", "finance"].includes(staff.role)) notFound();
  const d = (await read<View>(staff, "staff_read", "investors"))!;
  const s = d.settings;
  return (
    <>
      <PageHead title="Investors" purpose={`The register: each investor, their signed agreements, the money received and the Returns (${s.yearly_bps / 100}% a year after ${s.lockup_months} months of lockup, paid on day ${s.payment_day} of the next month). Finance records money in and out; an Admin adds investors and sends agreements.`} />
      {!d.on && <Card title="Investors are off" tone="next"><p className="font-body text-sm">Zillions takes no investors yet. An Admin turns this on in <Link className="underline" href="/admin/settings">Settings</Link>, investors, enabled true. The register, the agreements and the investor pages then open.</p></Card>}
      {d.on && staff.role === "admin" && <Card title="Add an investor"><ActionForm run={investorSaveAction} label="Add the investor">
        <label>Full name<br /><input name="name" required maxLength={120} className={input} /></label>
        <label>Email<br /><input name="email" type="email" required className={input} /></label>
        <label>Phone (optional)<br /><input name="phone" maxLength={30} className={input} /></label>
      </ActionForm></Card>}
      {d.due.length > 0 && <Card title={`Returns to pay (${d.due.length})`} tone="next">
        <ul className="font-body text-sm flex flex-col gap-3" data-testid="returns-due">{d.due.map((r) => <li key={r.investment_id + r.month} className="flex flex-wrap items-end gap-3">
          <span><Link className="underline" href={`/staff/investors/${r.investor_id}`}>{r.investor}</Link>, {r.number}, {longMonth(r.month)}: {cad(r.return_cents)} {dueOn(r.payment_date)}</span>
          <Act action="investor_return_pay" label="Record the payment" fields={{ investment_id: r.investment_id, month: r.month }} done="Recorded. The investor is emailed.">
            <label className="font-body text-sm">Transfer reference<br /><input name="reference" required minLength={3} maxLength={120} className={input} /></label></Act></li>)}</ul></Card>}
      <Card title="Register">
        <div role="region" aria-label="Investors" tabIndex={0} className="overflow-x-auto">
          <table className="w-full font-body text-sm"><caption className="sr-only">Investors, newest first</caption>
            <thead><tr className="text-left"><th scope="col" className="p-2">Investor</th><th scope="col" className="p-2">Investments</th><th scope="col" className="p-2 text-right">Invested now</th><th scope="col" className="p-2 text-right">Owing</th></tr></thead>
            <tbody>
              {d.investors.length === 0 && <tr><td colSpan={4} className="p-4 text-center">No investors yet.</td></tr>}
              {d.investors.map((v) => <tr key={v.id} className="border-t border-brand-grey-dark"><th data-l="Investor" scope="row" className="p-2 text-left font-normal"><Link className="underline" href={`/staff/investors/${v.id}`}>{v.name}</Link> {v.status !== "active" && <Badge s="closed">closed</Badge>}</th>
                <td data-l="Investments" className="p-2">{v.investments.map((i) => `${i.number} ${STATUS[i.status] ?? i.status}`).join(", ") || "None"}</td>
                <td data-l="Invested now" className="p-2 text-right">{cad(v.investments.filter((i) => i.status === "active").reduce((t, i) => t + i.invested_now_cents, 0))}</td>
                <td data-l="Owing" className="p-2 text-right">{cad(v.investments.reduce((t, i) => t + i.owing_cents, 0))}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
