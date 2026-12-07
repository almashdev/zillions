import { Act } from "@/features/staff/Act";
import { Card, PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { needStaff, read, when } from "@/features/staff/need";

export const metadata = { title: "Payouts to banks" };
interface Data {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; shop: string | null }>;
  waiting: Array<{ id: string; shop: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean }>;
  failed: Array<{ id: string; reference: string; amount_cents: number; error: string | null }>;
  on: boolean;
}

// Print shop payouts through Airwallex (REQ-088). A shop's bank account is verified here first (call the shop and read back
// the last four digits); each payout is then approved here and the tick sends it. Without a verified bank account a payout
// stays an Interac e-Transfer To do.
export default async function AdminPayouts() {
  const staff = await needStaff();
  const d = await read<Data>(staff, "admin_read", "payout_approvals");
  if (!d) return <PageHead title="Payouts to banks" purpose="This page is for Admin." />;
  return (
    <>
      <PageHead title="Payouts to banks" purpose="Verify a shop's bank account, then approve each payout. Nothing is sent through Airwallex without your approval." />
      <div className="grid gap-6">
        <Card title="Sending">
          <Act action="payout_desk_do" label={d.on ? "Turn off" : "Turn on"} tone="plain" fields={{ what: "switch", on: d.on ? "false" : "true" }} done="Saved.">
            <p className="font-body basis-full">{d.on ? "On: approved payouts are sent through Airwallex." : "Off: nothing is sent through Airwallex; every payout is paid by hand."}</p>
          </Act>
        </Card>
        <Card title={`Bank accounts to verify (${d.banks.length})`}>
          {d.banks.length === 0 ? <p className="font-body">None waiting.</p> : <ul className="grid gap-3 font-body">{d.banks.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-grey-dark pb-3">
              <span className="min-w-0 break-words"><strong>{b.shop ?? "Shop"}</strong>: {b.holder}, institution {b.institution_no}, transit {b.transit_no}, account ending {b.last4}</span>
              <Act action="payout_desk_do" label="Verified with the shop" fields={{ what: "verify", id: b.id }} done="Verified." /></li>))}</ul>}
        </Card>
        <Card title={`Payouts to approve (${d.waiting.length})`}>
          {d.waiting.length === 0 ? <p className="font-body">None waiting.</p> : <ul className="grid gap-3 font-body">{d.waiting.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-grey-dark pb-3">
              <span className="min-w-0 break-words"><strong>{w.shop ?? "Payee"}</strong>: {cad(w.amount_cents)} for {w.reference}, due {when(w.eligible_at)}</span>
              {w.bank_verified ? <Act action="payout_desk_do" label="Approve" fields={{ what: "approve", id: w.id }} done="Approved. It is sent on the next run." /> : <span>No verified bank account: paid by hand</span>}</li>))}</ul>}
        </Card>
        {d.failed.length > 0 && <Card title="Failed payouts"><ul className="grid gap-2 font-body">{d.failed.map((f) => <li key={f.id} className="break-words">{cad(f.amount_cents)} for {f.reference}: {f.error ?? "failed"}</li>)}</ul></Card>}
      </div>
    </>
  );
}
