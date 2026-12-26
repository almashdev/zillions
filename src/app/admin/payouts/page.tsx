import { Act } from "@/features/staff/Act";
import { Card, PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { paidAsk, stuck, type StuckPayout } from "@/features/staff/stuck-payout";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Payouts to banks" };
interface Data {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; shop: string | null }>;
  waiting: Array<{ id: string; shop: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean; hand: boolean }>;
  failed: StuckPayout[];
  on: boolean;
}

// Print shop payouts through Airwallex (REQ-088). A shop's bank account is verified here first (call the shop and read back
// the last four digits); each payout is then approved here and the tick sends it. Without a verified bank account a payout
// stays an Interac e-Transfer To do, ended here with Paid by e-Transfer. What did not go is released or cancelled here.
export default async function AdminPayouts() {
  const staff = await needStaff();
  const d = await read<Data>(staff, "admin_read", "payout_approvals");
  if (!d) return <PageHead title="Payouts to banks" purpose="This page is for Admin." />;
  return (
    <>
      <PageHead title="Payouts to banks" purpose="Verify a shop's bank account, then approve each payout." />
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
          {d.waiting.length === 0 ? <p className="font-body">None waiting.</p> : <Listed id="payouts-to-approve" order="usual" filters={["Bank"]} by={d.waiting.map((w) => ({ Shop: w.shop ?? "Payee", Bank: w.bank_verified ? "Bank verified" : "Paid by hand" }))}><ul className="grid gap-3 font-body">{d.waiting.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-grey-dark pb-3">
              <span className="min-w-0 break-words"><strong>{w.shop ?? "Payee"}</strong>: {cad(w.amount_cents)} for {w.reference}, due {when(w.eligible_at)}</span>
              {w.bank_verified ? <Act action="payout_desk_do" label="Approve" fields={{ what: "approve", id: w.id }} done="Approved. It is sent on the next run." /> : w.hand ? null : <span>No verified bank account: paid by hand</span>}{w.hand && <Paid p={w} />}</li>))}</ul></Listed>}
        </Card>
        {d.failed.length > 0 && <Card title="Payouts that did not go">
          <p className="font-body mb-3">Release sends it back to be approved again. Cancel ends it: the money stays with Zillions.</p>
          <ul className="grid gap-3 font-body">{d.failed.map((f) => <Stuck key={f.id} f={f} />)}</ul></Card>}
      </div>
    </>
  );
}

const Paid = ({ p }: { p: { id: string; amount_cents: number; reference: string } }) => <Act action="payout_desk_do" label="Paid by e-Transfer" tone="plain" fields={{ what: "paid", id: p.id }} ask={paidAsk(p)} done="Saved as paid by hand." />;
const Tick = ({ label }: { label: string }) => <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="checked" value="true" required className="w-5 h-5 shrink-0" /><span className="min-w-0 break-words">{label}</span></label>;

function Stuck({ f }: { f: StuckPayout }) {
  const s = stuck(f);
  return (
    <li className="border-b border-brand-grey-dark pb-3 min-w-0">
      <p className="break-words"><strong>{f.shop ?? "Payee"}</strong>: {cad(f.amount_cents)} for {f.reference}. {s.why}</p>
      {s.ids && <p className="text-sm text-brand-black/80 break-all">{s.ids}</p>}
      {f.hand && <div className="mt-2"><Paid p={f} /></div>}
      <details className="mt-1"><summary className="min-h-11 inline-flex items-center underline cursor-pointer">Release or cancel</summary>
        <div className="grid gap-5 pt-2">
          {s.release && <Act action="payout_desk_do" label="Release" fields={{ what: "release", id: f.id }} ask={s.release.ask} done="Released. Approve it to send it again.">{s.release.tick && <Tick label={s.release.tick} />}</Act>}
          <Act action="payout_desk_do" label="Cancel the payout" tone="plain" fields={{ what: "cancel", id: f.id }} ask={s.cancel.ask} done="Cancelled. It will not be paid.">
            {s.cancel.tick && <Tick label={s.cancel.tick} />}
            <label className="grid gap-1 min-w-0"><span>Why</span><input name="reason" required minLength={3} maxLength={300} className="h-11 px-3 border border-brand-grey-dark w-full" /></label>
          </Act>
        </div>
      </details>
    </li>
  );
}
