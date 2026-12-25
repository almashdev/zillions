import { longDay } from "@/lib/clock";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Card, Kv, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { ActionForm } from "@/features/investors/ActionForm";
import { investmentSendAction, investorSaveAction } from "@/server/investor-actions";
import { dueOn, STATUS, type Investment } from "@/server/investors";
import { longMonth } from "@/lib/clock";

export const metadata = { title: "Investor" };
export const dynamic = "force-dynamic";
interface Investor { id: string; name: string; email: string; phone: string | null; status: string; notes: string | null; created_at: string; investments: Investment[] }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const howPaid = (i: Investment) => (i.reinvest_months === null ? "reinvested" : i.reinvest_months === 0 ? "paid monthly" : `reinvested ${i.reinvest_months} months, then paid`);

// One investor: details, each investment from draft to signed to active, its Returns, and the actions of each step.
export default async function InvestorPage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await needStaff();
  if (!["admin", "finance"].includes(staff.role)) notFound();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const v = await read<Investor | null>(staff, "staff_read", "investor", { id });
  if (!v) notFound();
  const admin = staff.role === "admin";
  return (
    <>
      <PageHead title={v.name} purpose="An investor on the register: their investments, the agreement of each, the money received and every Return." />
      <p className="font-body text-sm mb-4"><Link className="underline" href="/staff/investors">All investors</Link></p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          {v.investments.length === 0 && <Card title="Investments"><p className="font-body text-sm">No investments yet.</p></Card>}
          {v.investments.map((i) => (
            <Card key={i.id} title={`${i.number}: ${cad(i.amount_cents)}, ${STATUS[i.status] ?? i.status}`} tone={i.status === "signed" ? "next" : undefined}>
              <Kv rows={[["Terms", `${i.yearly_bps / 100}% a year, ${i.lockup_months} months lockup, ${howPaid(i)}, paid on day ${i.payment_day}`], ["Investment Date", i.invested_on ? longDay(i.invested_on) : "When the money arrives"],
                ["Lockup ends", i.lockup_end ? longDay(i.lockup_end) : ""], ["Invested now", cad(i.invested_now_cents)], ["Returns earned", cad(i.earned_cents)], ["Paid", cad(i.paid_cents)], ["Owing", cad(i.owing_cents)]]} />
              <div className="flex flex-col gap-3 mt-4">
                {admin && (i.status === "draft" || i.status === "sent") && <ActionForm run={investmentSendAction} label={i.status === "draft" ? "Send the agreement to sign" : "Send a new sign link"}><input type="hidden" name="id" value={i.id} /></ActionForm>}
                {i.status === "signed" && <Act action="investment_received" label="Record the money received" fields={{ id: i.id }} done="Recorded. The lockup runs from that day.">
                  <label className="font-body text-sm">Day it arrived<br /><input name="received_on" type="date" required className={input} /></label>
                  <label className="font-body text-sm">Transfer reference<br /><input name="reference" required minLength={3} maxLength={120} className={input} /></label></Act>}
                {admin && (i.status === "draft" || i.status === "sent") && <Act action="investment_close" label="Void" tone="plain" fields={{ id: i.id }} done="Voided." />}
                {admin && i.status === "active" && <Act action="investment_close" label="End the investment" tone="plain" fields={{ id: i.id }} done="Ended. Returns stop after that day.">
                  <label className="font-body text-sm">Last day<br /><input name="ended_on" type="date" required className={input} /></label></Act>}
              </div>
              {i.returns.length > 0 && <div role="region" aria-label={`Returns of ${i.number}`} tabIndex={0} className="overflow-x-auto mt-4">
                <table className="w-full font-body text-sm"><caption className="sr-only">Returns, newest first</caption>
                  <thead><tr className="text-left"><th scope="col" className="p-2">Month</th><th scope="col" className="p-2 text-right">At start</th><th scope="col" className="p-2 text-right">Return</th><th scope="col" className="p-2">How</th></tr></thead>
                  <tbody>{i.returns.map((r) => <tr key={r.month} className="border-t border-brand-grey-dark"><td data-l="Month" className="p-2">{longMonth(r.month)}{r.days < r.days_in_month ? ` (${r.days} days)` : ""}</td>
                    <td data-l="At start" className="p-2 text-right">{cad(r.opening_cents)}</td><td data-l="Return" className="p-2 text-right">{cad(r.return_cents)}</td>
                    <td data-l="How" className="p-2">{r.mode === "reinvest" ? "Reinvested" : r.paid_at ? "Paid" : dueOn(r.payment_date, "Due")}</td></tr>)}</tbody>
                </table></div>}
            </Card>
          ))}
        </div>
        <aside className="flex flex-col gap-6">
          <Card title="Details"><Kv rows={[["Email", v.email], ["Phone", v.phone ?? ""], ["Status", v.status], ["On the register since", longDay(v.created_at)]]} />
            {admin && <div className="mt-4"><ActionForm run={investorSaveAction} label="Save" tone="plain"><input type="hidden" name="id" value={v.id} />
              <label>Phone<br /><input name="phone" defaultValue={v.phone ?? ""} maxLength={30} className={input} /></label>
              <label>Status<br /><select name="status" defaultValue={v.status} className={input}><option value="active">Active</option><option value="closed">Closed</option></select></label>
              <label className="flex items-center gap-2"><input type="checkbox" name="new_key" /> Send a new private page link</label></ActionForm></div>}
          </Card>
          {admin && v.status === "active" && <Card title="Add an investment"><Act action="investment_add" label="Add the draft" fields={{ investor_id: v.id }} done="Added as a draft. Send the agreement next.">
            <label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required placeholder="25000" className={`${input} w-32`} /></label>
            <label className="font-body text-sm">Returns<br /><select name="returns" className={input}><option value="pay">Paid monthly</option><option value="reinvest">Reinvested</option><option value="switch">Reinvested 12 months, then paid</option></select></label>
          </Act></Card>}
        </aside>
      </div>
    </>
  );
}
