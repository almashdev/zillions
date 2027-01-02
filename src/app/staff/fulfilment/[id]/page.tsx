import { longDay } from "@/lib/clock";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { QcCard } from "@/features/shop/QcCard";
import { StepFix } from "@/features/staff/StepFix";
import { jobSteps } from "@/features/orders/step-fix";
import type { Qc } from "@/server/fulfilment";
import { jobEvent, JOB_ISSUE, JOB_STATUS, PAYOUT_STATUS, PO_STATUS } from "@/features/shop/labels";

export const metadata = { title: "Job" };
interface Job {
  id: string; number: string; status: string; issue: string | null; issue_note: string | null; item: string; order_id: string; order_number: string; order_status: string; customer_name: string; province: string;
  shop_id: string | null; shop_name: string | null; provider_name: string | null; quantity: number; revenue_cents: number; shipping_cents: number; blanks_cost_cents: number; print_cost_cents: number;
  platform_fee_cents: number; payout_cents: number; margin_cents: number; white_label: boolean; print_due: string | null; ship_due: string | null; carrier: string | null; tracking: string | null; late: boolean;
  pos: Array<{ id: string; number: string; status: string; total_cents: number; sent_at: string | null; confirmed_at: string | null; expected_on: string | null; carrier: string | null; tracking: string | null; provider_ref: string | null; problem_note: string | null; lines: Array<{ style: string; color: string; size: string; qty: number }> }>;
  events: Array<{ at: string; kind: string; actor: string; note: string | null; by: string | null }>;
  shops: Array<{ id: string; name: string; price_cents: number | null; open_pieces: number }>;
  payout: { status: string; eligible_at: string; transfer_id: string | null } | null;
  qc: Qc; reprint_of_number: string | null; claims: Array<{ id: string; number: string; kind: string; status: string }>;
}
const STEPS = ["blanks_shipped", "blanks_received", "printing", "printed", "shipped", "delivered"];
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// One job: where it is, its money, its purchase orders and history. Production and Admin route it again, move it on,
// flag or clear a problem, resend the purchase order or cancel it; the database refuses anything out of order.
export default async function FulfilmentJob({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const j = /^[0-9a-f-]{36}$/.test(id) ? await read<Job>(staff, "staff_read", "fulfilment_job", { id }) : null;
  if (!j) notFound();
  const may = staff.role === "admin" || staff.role === "production";
  const open = !["shipped", "delivered", "cancelled"].includes(j.status);
  const next = STEPS.filter((s) => STEPS.indexOf(s) > STEPS.indexOf(j.status) || ["routed", "blanks_ordered", "unrouted"].includes(j.status));
  return (
    <>
      <Live topics={["fulfilment"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/fulfilment" className="underline">All jobs</Link></p>
      <p className="label-red mb-1">{JOB_STATUS[j.status] ?? j.status}{j.late ? ", late" : ""}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">Job {j.number}</h1>
      {j.reprint_of_number && <p className="font-body text-sm mb-2">Reprint of job {j.reprint_of_number}.</p>}
      <p className="font-body text-sm mb-6">{j.item}. Order <Link className="underline" href={`/staff/orders/${j.order_id}`}>{j.order_number}</Link> for {j.customer_name}, ships to {j.province}.</p>
      {j.issue && <Card title={JOB_ISSUE[j.issue] ?? "Problem"} tone="warn"><p className="font-body text-sm mb-3">{j.issue_note}</p>{may && <Act action="fulfilment_act" label="Problem solved" tone="plain" fields={{ id: j.id, do: "clear" }} done="Cleared."><input name="note" aria-label="What was done" placeholder="What was done" className={input} /></Act>}</Card>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card title="Route">
            <Kv rows={[["Print shop", j.shop_id ? <Link className="underline" href={`/staff/print-shops/${j.shop_id}`}>{j.shop_name}</Link> : "None yet"], ["Blanks from", j.provider_name ?? "None yet"],
              ["Print by", j.print_due ? longDay(j.print_due) : ""], ["Ship by", j.ship_due ? longDay(j.ship_due) : ""], ["Tracking", j.tracking ? `${j.carrier ?? ""} ${j.tracking}` : ""]]} />
            {may && open && ["unrouted", "routed", "blanks_ordered"].includes(j.status) && (
              <div className="flex flex-col gap-3 mt-4">
                <Act action="fulfilment_act" label="Route again (best shop)" fields={{ id: j.id, do: "route" }} done="Routed." />
                {j.shop_id && <Act action="fulfilment_act" label="Route to another shop" tone="plain" fields={{ id: j.id, do: "route", skip: "true" }} done="Routed." />}
                {j.shops.length > 0 && <Act action="fulfilment_act" label="Send to this shop" tone="plain" fields={{ id: j.id, do: "route" }} done="Routed.">
                  <label className="font-body text-sm">Shop<br /><select name="shop_id" className={input}>{j.shops.map((s) => <option key={s.id} value={s.id}>{s.name}{s.price_cents !== null ? `, ${cad(s.price_cents)}` : ""}, {s.open_pieces} pieces open</option>)}</select></label>
                </Act>}
              </div>
            )}
            {open && (may || staff.role === "finance") && <p className="font-body text-sm mt-4"><Link className="underline inline-flex min-h-11 items-center" href={`/staff/supplier-prices?job=${j.id}`}>Compare prices of suppliers for this job</Link></p>}
          </Card>
          <Card title="Blanks purchase orders">
            {j.pos.length === 0 ? <p className="font-body text-sm">None. A purchase order is made when a provider has every size in stock.</p> : (
              <ul className="flex flex-col gap-3 font-body text-sm">{j.pos.map((p) => (
                <li key={p.id} className="border-t border-brand-grey-dark pt-2">
                  <p><strong>{p.number}</strong> <Badge s={p.status}>{PO_STATUS[p.status] ?? p.status}</Badge> {cad(p.total_cents)}</p>
                  <p>{p.lines.map((l) => `${l.qty} x ${l.style} ${l.color} ${l.size}`).join(", ")}</p>
                  <p className="text-brand-black/70">{p.sent_at ? `Sent ${when(p.sent_at)}` : "Not sent"}{p.confirmed_at ? `. Confirmed ${when(p.confirmed_at)}` : ""}{p.expected_on ? `, arriving ${longDay(p.expected_on)}` : ""}{p.provider_ref ? `. Their ref ${p.provider_ref}` : ""}{p.tracking ? `. ${p.carrier ?? ""} ${p.tracking}` : ""}</p>
                  {p.problem_note && <p className="text-brand-red">{p.problem_note}</p>}
                </li>))}</ul>
            )}
            {may && j.pos.some((p) => p.status === "draft" || p.status === "sent") && <div className="mt-3"><Act action="fulfilment_act" label="Send the purchase order now" tone="plain" fields={{ id: j.id, do: "po_send" }} done="Sent to the provider." /></div>}
          </Card>
          {j.status !== "cancelled" && <QcCard jobId={j.id} qc={j.qc} upload={false} photoHref={(p) => `/staff/fulfilment/${j.id}/qc/${p}`} />}
          {j.claims.length > 0 && <Card title="Problems the customer reported"><ul className="font-body text-sm flex flex-col gap-1">{j.claims.map((c) => <li key={c.id}><Link className="underline" href={`/staff/claims/${c.id}`}>{c.number}</Link>: {c.kind.replace(/_/g, " ")}, {c.status.replace(/_/g, " ")}</li>)}</ul></Card>}
          <Card title="History">
            <ol className="flex flex-col gap-2 font-body text-sm">{j.events.map((e, i) => <li key={i} className="border-t border-brand-grey-dark pt-2"><span className="text-brand-black/70">{when(e.at)}, {e.by ?? e.actor}</span><br />{jobEvent(e)}</li>)}</ol>
          </Card>
        </div>
        <aside className="flex flex-col gap-6">
          <Card title="Money">
            <Kv rows={[["Line as sold", cad(j.revenue_cents)], ["Shipping share", cad(j.shipping_cents)], ["Blanks", cad(j.blanks_cost_cents)], ...(j.white_label ? [["Platform fee", cad(j.platform_fee_cents)] as [string, string]] : [["Shop price", cad(j.print_cost_cents)] as [string, string]]),
              ["Paid to the shop", cad(j.payout_cents)], ["Zillions keeps", cad(j.margin_cents)], ["Payout", j.payout ? `${PAYOUT_STATUS[j.payout.status] ?? j.payout.status}, ${when(j.payout.eligible_at)}` : "When it ships"]]} />
          </Card>
          {may && !open && j.status !== "cancelled" && <Card title="Steps"><p className="font-body text-sm">This job is {(JOB_STATUS[j.status] ?? j.status).toLowerCase()}.</p><StepFix of="job" id={j.id} steps={jobSteps(j.status)} /></Card>}
          {may && open && j.status !== "unrouted" && (
            <Card title="Move it on">
              <p className="font-body text-sm mb-3">The shop does this in its portal. Use it when the shop asks you to.</p>
              <div className="flex flex-col gap-3">{next.map((s) => (
                <Act key={s} action="fulfilment_act" label={`Mark ${(JOB_STATUS[s] ?? s).toLowerCase()}`} tone="plain" fields={{ id: j.id, do: "step", to: s }} done="Saved.">
                  {(s === "printed" || s === "shipped") && <label className="font-body text-sm basis-full">If quality check photos are missing, the reason<br /><input name="waive" className={`${input} w-full`} placeholder="For example: the shop emailed the photos" /></label>}
                  {s === "shipped" && <><label className="font-body text-sm">Carrier<br /><input name="carrier" className={input} /></label><label className="font-body text-sm">Tracking<br /><input name="tracking" className={input} /></label></>}
                </Act>))}</div>
              <StepFix of="job" id={j.id} steps={jobSteps(j.status)} />
            </Card>
          )}
          {may && open && (
            <Card title="Problem or cancel">
              <Act action="fulfilment_act" label="Flag a problem" tone="plain" fields={{ id: j.id, do: "issue" }} done="Flagged. A To-do is open.">
                <label className="font-body text-sm">Kind<br /><select name="kind" className={input}>{Object.entries(JOB_ISSUE).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
                <label className="font-body text-sm basis-full">What happened<br /><textarea name="note" className={`${input} w-full h-20 py-2`} maxLength={2000} /></label>
              </Act>
              <div className="mt-4"><Act action="fulfilment_act" label="Cancel this job" tone="plain" fields={{ id: j.id, do: "cancel" }} done="Cancelled." /></div>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
