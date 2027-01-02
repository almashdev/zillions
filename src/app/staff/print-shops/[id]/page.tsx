import { CHARGES, chargeWords, type ShopCharge } from "@/features/shop/charges";
import Link from "next/link";
import "@almash/kit/steps/steps.css";
import type { Track } from "@almash/kit/steps";
import { StepsCard } from "@almash/kit/steps/StepsCard";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { JOB_STATUS, METHOD, PAYOUT_STATUS, REWARD_STATUS, SHOP_STATUS, type Referrals } from "@/features/shop/labels";
import { ShopForm, type ShopFormValues } from "@/features/shop/ShopForm";
import { printShopSave } from "@/server/fulfilment-actions";
import { StaffDataChecks } from "@/features/staff/DataChecks";
import { Listed } from "@almash/kit/list/listed";
import { longMonth } from "@/lib/clock";
import { TermsCard } from "@/features/shop/TermsCard";
import { ShopDocumentsCard } from "@/features/shop/DocumentsCard";
import { MeetingCard } from "@/features/meetings/MeetingCard";
import type { ShopDocument } from "@/features/shop/documents";
import type { ShopAgreement, ShopFees } from "@/server/fulfilment";
import { isoDay } from "@almash/kit/time";

export const metadata = { title: "Print shop" };
type Shop = ShopFormValues & { id: string; name: string; status: string; email: string; slug: string; open_pieces: number; jobs_done: number; agreement_signed_at: string | null; notes: string | null; created_at: string; data_checks: unknown; agreement: ShopAgreement; fees: ShopFees; documents: ShopDocument[] | null; first_choice: boolean; steps: Track | null;
  payout_account: { payouts_enabled: boolean; currently_due: string[] } | null; jobs: Array<{ id: string; number: string; status: string; quantity: number; payout_cents: number; created_at: string }>;
  payouts: Array<{ id: string; reference: string; amount_cents: number; status: string; eligible_at: string }> };
const field = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const MOVES: Record<string, Array<[string, string]>> = { applied: [["approved", "Approve"], ["declined", "Decline"]], approved: [["active", "Activate"], ["paused", "Pause"]], active: [["paused", "Pause"], ["ended", "End"]], paused: [["active", "Activate"], ["ended", "End"]], declined: [["approved", "Approve"]] };

// One shop: status, agreement, payout account, profile and rates (Admin edits), its jobs and payouts.
export default async function PrintShop({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const s = /^[0-9a-f-]{36}$/.test(id) ? await read<Shop>(staff, "staff_read", "print_shop", { id }) : null;
  if (!s) notFound();
  const admin = staff.role === "admin";
  const money = admin || staff.role === "finance";
  const refs = await read<Referrals>(staff, "staff_read", "shop_referrals", { shop_id: s.id });
  const statements = money ? (await read<Array<{ id: string; period_start: string; earned_cents: number; charges_cents: number; paid_cents: number }>>(staff, "staff_read", "shop_statements", { shop_id: s.id })) ?? [] : [];
  const charges = money ? (await read<ShopCharge[]>(staff, "staff_read", "shop_charges", { shop_id: s.id })) ?? [] : [];
  return (
    <>
      <Live topics={["fulfilment"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/print-shops" className="underline">All print shops</Link></p>
      <p className="label-red mb-1">{SHOP_STATUS[s.status] ?? s.status}{s.first_choice && s.status === "active" ? ", first choice for new jobs" : ""}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">{s.name}</h1>
      <p className="font-body text-sm mb-6">{s.is_test ? "Test shop: emails go to the test inbox. " : ""}{s.email}{s.phone ? `, ${s.phone}` : ""}. Applied {when(s.created_at)}</p>
      {money && <p className="mb-6"><Link data-bm="sm" href={`/staff/invoices/new?who=${s.id}`} className="inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">New invoice</Link></p>}
      <StaffDataChecks issues={s.data_checks} who={s.name} ids={{ shop: s.id }} remind={{ subject: "shop", id: s.id }} />
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          {s.steps?.stage && <Card title="Joining"><StepsCard t={s.steps} viewer="staff" brand="Zillions" supplier="the shop" script={{ first_name: (s.contact_name ?? "").split(" ")[0] || "there" }}
            actions={s.steps.actor === "owner" && (admin || staff.role === "production") && <Act action="shop_step_nudge" label="Email a reminder" tone="plain" fields={{ id: s.id }} done="Reminder sent." />} /></Card>}
          <Card title="Profile and rates">{admin ? <ShopForm action={printShopSave} v={s} admin /> : (
            <Kv rows={[["Methods", (s.capabilities ?? []).map((c) => METHOD[c] ?? c).join(", ")], ["Rates", (s.rates ?? []).map((r) => `${METHOD[r.method] ?? r.method} ${cad(r.unit_cents)}`).join(", ")],
              ["Capacity", `${s.capacity_per_day} pieces a day`], ["Area", (s.service_provinces ?? []).join(", ") || "All Canada"]]} />)}
          </Card>
          {money && <Card title="Statements">
            {statements.length === 0 ? <p className="font-body text-sm">None yet. Each month's statement is made on the 2nd of the next month.</p> : <ul className="font-body text-sm flex flex-col gap-1">{statements.map((x) => <li key={x.id}><Link className="underline" href={`/staff/print-shops/${s.id}/statements/${x.id}`}>{longMonth(x.period_start)}</Link>: earned {cad(x.earned_cents)}, charges {cad(x.charges_cents)}, paid {cad(x.paid_cents)}</li>)}</ul>}
            <div className="mt-3"><Act action="shop_statement_make" label="Make this month's statement so far" tone="plain" fields={{ shop_id: s.id, month: isoDay() }} done="Made. It is in the list." /></div>
            <h3 id="charges" className="scroll-mt-24 mt-6 mb-2 font-body text-sm font-bold">{CHARGES.title}</h3>
            {charges.length === 0 ? <p className="font-body text-sm">None.</p> : <ul className="font-body text-sm flex flex-col gap-4" data-testid="shop-charges">{charges.map((c) => <li key={c.id} className="border-t border-brand-grey-dark pt-3">
              <p className="flex flex-wrap justify-between gap-x-4"><span className="min-w-0 break-words"><strong>{c.number}</strong>, {when(c.at)}: {c.what}</span><span>{cad(c.amount_cents)}</span></p><p className="text-brand-black/70 mb-2">{chargeWords(c, when)}</p>
              {c.kind === "charge" && c.status === "open" && <details><summary className="underline cursor-pointer min-h-11 flex items-center">Close this charge</summary><div className="flex flex-col gap-4">
                {!c.waits && <Act action="shop_charge_act" guide="shop-charge-paid" label="Record an e-Transfer" fields={{ id: c.id, do: "paid" }} done="Recorded. The shop is emailed."><label>Amount received ($), {cad(c.left_cents)} is open<br /><input name="amount" inputMode="decimal" required maxLength={12} autoComplete="off" className={field} /></label><label>e-Transfer reference<br /><input name="reference" required minLength={3} maxLength={60} autoComplete="off" className={field} /></label>
                  <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="accepted" required className="w-5 h-5" />I accepted it and the money is in the bank account</label></Act>}
                <Act action="shop_charge_act" guide="shop-charge-void" label="Void the charge" tone="plain" ask={`Void ${c.number}? The shop owes nothing more for it.`} fields={{ id: c.id, do: "void" }} done="Void. The shop is emailed."><label className="basis-full">Why (the shop reads it)<br /><input name="reason" required minLength={5} maxLength={300} autoComplete="off" className={`${field} w-full`} /></label></Act>
              </div></details>}</li>)}</ul>}
          </Card>}
          {refs && <Card title="Referrals">
            <p className="font-body text-sm mb-2">{refs.referred_by ? <>Referred by <Link className="underline" href={`/staff/print-shops/${refs.referred_by.id}`}>{refs.referred_by.name}</Link>. </> : ""}Their link: {refs.link}</p>
            {refs.rows.length === 0 ? <p className="font-body text-sm">No shops have joined through their link yet.</p> : <ul className="font-body text-sm flex flex-col gap-3">{refs.rows.map((r) => <li key={r.id}>
              <Link className="underline" href={`/staff/print-shops/${r.shop_id}`}>{r.shop}</Link>: {cad(r.amount_cents)} <Badge s={r.status}>{REWARD_STATUS[r.status] ?? r.status}</Badge> {r.jobs_shipped} of {r.after_jobs} jobs shipped{r.reference ? `, reference ${r.reference}` : ""}
              {money && r.status === "due" && <div className="mt-2"><Act action="shop_referral_pay" label="Record the payment" fields={{ id: r.id }} done="Recorded. The shop is emailed.">
                <label className="font-body text-sm">Payment reference<br /><input name="reference" required minLength={3} maxLength={60} className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white" /></label>
              </Act></div>}</li>)}</ul>}
          </Card>}
          {s.documents && <ShopDocumentsCard shop={{ id: s.id, name: s.name, status: s.status }} items={s.documents} />}
          <Card title="Jobs">
            {s.jobs.length === 0 ? <p className="font-body text-sm">No jobs yet.</p> : <Listed id="shop-jobs" filters={["Status"]} by={s.jobs.map((j) => ({ Job: j.number, Status: JOB_STATUS[j.status] ?? j.status, Added: when(j.created_at) }))}><ul className="font-body text-sm flex flex-col gap-1">{s.jobs.map((j) => <li key={j.id}><Link href={`/staff/fulfilment/${j.id}`} className="underline">{j.number}</Link> {JOB_STATUS[j.status] ?? j.status}, {j.quantity} pieces, {cad(j.payout_cents)} <span className="text-brand-black/70">{when(j.created_at)}</span></li>)}</ul></Listed>}
          </Card>
        </div>
        <aside className="flex flex-col gap-6">
          <Card title="Status">
            <Kv rows={[["Agreement", s.agreement_signed_at ? `Signed ${when(s.agreement_signed_at)}` : "Not signed yet"], ["Payout account", s.payout_account?.payouts_enabled ? "Ready" : "Not set up yet"],
              ["Open pieces", String(s.open_pieces)], ["Jobs shipped", String(s.jobs_done)]]} />
            {admin && <div className="flex flex-col gap-3 mt-4">{(MOVES[s.status] ?? []).map(([to, label]) => <Act key={to} action="print_shop_status" label={label} tone={to === "approved" || to === "active" ? "red" : "plain"} fields={{ id: s.id, status: to }} done={`${SHOP_STATUS[to]}.`} />)}
              {(s.status === "applied" || s.status === "approved") && <Act action="print_shop_ask" label="Ask for more" tone="plain" fields={{ id: s.id }} done="Emailed to the shop.">
                <label className="font-body text-sm basis-full">What you need from them<br /><textarea name="note" required minLength={10} maxLength={1000} className="h-20 w-full px-3 py-2 border border-brand-grey-dark font-body text-sm bg-white" /></label>
              </Act>}
              {(s.status === "active" || s.first_choice) && <><Act action="print_shop_first" label={s.first_choice ? "No first choice" : "Make it the first choice"} tone="plain" fields={{ id: s.id, on: String(!s.first_choice) }} done={s.first_choice ? "New jobs go to the lowest rate again." : "Saved. It gets each new job it can print."} />
                <p className="font-body text-sm">{s.first_choice && s.status !== "active" ? "It is the first choice, but it gets no jobs until it is active again." : s.first_choice ? "Each new job it can print goes here first. Without a first choice, the lowest rate wins." : "It then gets each new job it can print, before a lower rate. You can still pick another shop on a job."}</p></>}</div>}
          </Card>
          <TermsCard s={s} role={staff.role} />
          {(admin || staff.role === "production") && !["ended", "declined"].includes(s.status) && <MeetingCard staff={staff} about={{ shop_id: s.id }} topic={s.status === "applied" ? "Your application as a print shop" : "Working together"} />}
          <Card title="Payouts">
            {s.payouts.length === 0 ? <p className="font-body text-sm">None yet. A payout is scheduled when a job ships.</p> : <Listed id="shop-payout-list" order="newest" by={s.payouts.map((p) => ({ Job: p.reference, Status: PAYOUT_STATUS[p.status] ?? p.status }))}><ul className="font-body text-sm flex flex-col gap-1">{s.payouts.map((p) => <li key={p.id}>{p.reference} {cad(p.amount_cents)} <Badge s={p.status}>{PAYOUT_STATUS[p.status] ?? p.status}</Badge></li>)}</ul></Listed>}
            {(staff.role === "finance" || admin) && <p className="font-body text-sm mt-3"><Link href="/staff/payouts" className="underline">Hold or release payouts</Link></p>}
          </Card>
          {s.notes && <Card title="From the application"><p className="font-body text-sm whitespace-pre-line">{s.notes}</p></Card>}
        </aside>
      </div>
    </>
  );
}
