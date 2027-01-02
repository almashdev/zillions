import { longDay } from "@/lib/clock";
import Link from "next/link";
import { TextBox } from "@/features/staff/TextBox";
import { notFound } from "next/navigation";
import { EmailCard } from "@/features/staff/EmailCard";
import { RecordMail } from "@/features/staff/RecordMail";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { Badge } from "@/features/staff/kit";
import { needStaff, read, when, whenEnd } from "@/features/staff/need";
import { DesignFiles } from "@/features/orders/DesignFiles";
import { OrderSummary, STATUS_LABEL, cad, orderLabel } from "@/features/orders/OrderSummary";
import { backWords, EXTRA, extraLeft, extraUndo, extraWords, fixable, fixWords, GIFT_BACK, HELD_WORDS, PAY_WORDS, payWhat, refundWarning, type ExtraPayment, type StaffPayment } from "@/features/orders/payment-words";
import { ProofUpload } from "@/features/proofs/ProofUpload";
import { CallButton } from "@/features/staff/CallButton";
import { ShowNumber } from "@/features/staff/ShowNumber";
import { phoneHidden, phoneWords, type Replies } from "@/features/staff/leads";
import type { Order } from "@/types/database";
import { JOB_ISSUE, JOB_STATUS } from "@/features/shop/labels";
import { OrderChangeCard } from "@/features/staff/OrderChangeCard";
import { StepFix } from "@/features/staff/StepFix";
import { orderSteps as fixSteps, STEP_FIX } from "@/features/orders/step-fix";
import type { ChangeView } from "@/features/orders/change-words";
import { staffChangeLines } from "@/server/order-change";
import { StaffDataChecks } from "@/features/staff/DataChecks";

export const metadata = { title: "Order" };
interface Proof { id: string; version: number; status: string; note: string | null; changes_note: string | null; created_at: string; sent_at: string | null; decided_at: string | null; document_id: string; filename: string | null;
  signed_document_id: string | null; signed_at: string | null; signed_name: string | null; created_by_name: string | null; opened_at: string | null; link_status: string | null }
type Detail = Order & {
  change: ChangeView;
  customer_phone: string | null; data_checks: unknown; customer_id: string; next: string[]; events: Array<{ at: string; kind: string; to: string | null; note: string | null; by: string | null }>;
  proofs: Proof[]; proof_required: boolean; untold: boolean; price_open: boolean; print_by?: string | null; documents: Array<{ id: string; kind: string; filename: string | null; created_at: string }>;
  payments: StaffPayment[]; etransfer_cents: number; /** what gift cards paid and did not go back yet */ gift_cents: number; etransfer_answer?: string | null; extra_payments: ExtraPayment[]; refund_suggestion: { stage: string; pct: number; cents: number } | null; designs: Array<{ item_id: string; product_name: string; design_key: string | null; render_key: string | null }>;
};
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const box = "bg-white border border-brand-grey-dark p-5 scroll-mt-24";
const PROOF: Record<string, string> = { draft: "Not sent", sent: "Waiting for the customer", approved: "Approved", changes: "Changes asked", replaced: "Replaced" };
interface Job { id: string; number: string; status: string; issue: string | null; item: string; shop_name: string | null; provider_name: string | null; ship_due: string | null; tracking: string | null; carrier: string | null; late: boolean }
const SECTIONS = [["items", "Items and artwork"], ["proofs", "Proofs"], ["fulfilment", "Print shops"], ["change", "Changes"], ["price", "Price"], ["payment", "Payment"], ["shipping", "Shipping"], ["messages", "Messages"]] as const;

const Tell = () => <label className="font-body text-sm">Tell the customer by email<br /><select name="tell" defaultValue="on" className={input}><option value="on">On</option><option value="off">Off: no email about this change</option></select></label>;

const PayFields = ({ amount }: { amount: string }) => (<>
  <label className="font-body text-sm">{amount}<br /><input name="amount" inputMode="decimal" autoComplete="off" required maxLength={12} className={`${input} w-40`} /></label>
  <label className="font-body text-sm">e-Transfer reference<br /><input name="reference" autoComplete="off" required minLength={3} maxLength={60} className={`${input} w-56 max-w-full`} /></label></>);

// The order page in sections (ported from the reference booking page): items and artwork, proofs, payment, shipping, messages.
// Every staff role reads it; Production and Admin move the order; Production, Sales, Support and Admin send proofs.
export default async function StaffOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const ok = /^[0-9a-f-]{36}$/.test(id);
  const [o, jobs, replies] = ok ? await Promise.all([read<Detail>(staff, "staff_read", "order", { id }), read<Job[]>(staff, "staff_read", "order_fulfilment", { id }), read<Replies>(staff, "staff_read", "replies")]) : [null, null, null];
  if (!o) notFound();
  const askLines = !o.change.open && !o.change.stop ? await staffChangeLines(staff, o.id) : [];
  const mayMove = staff.role === "admin" || staff.role === "production";
  const mayPay = staff.role === "admin" || staff.role === "finance";
  const mayPrice = ["admin", "sales", "support"].includes(staff.role);
  const mayProof = staff.role !== "finance" && ["new", "paid", "in_production"].includes(o.status);
  const file = (doc: string) => `/staff/orders/${o.id}/files/${doc}`;
  const waitingProof = o.proof_required && o.next.includes("in_production") && !o.proofs.some((p) => p.status === "approved");
  return (
    <>
      <Live topics={["orders", "leads"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/orders" className="underline">All orders</Link></p>
      <p className="label-red mb-1">{orderLabel(o)}</p>
      <h1 className="font-display text-4xl tracking-widest mb-2">Order {o.number}</h1>
      <p className="font-body text-sm mb-4"><Link href={`/staff/customers/${o.customer_id}`} className="underline">{o.customer_name}</Link>, {o.customer_email}{o.customer_phone ? `, ${phoneWords(o.customer_phone)}` : ""}. Placed {whenEnd(o.created_at)}</p>
      {o.customer_phone && <div className="flex flex-wrap items-start gap-3 mb-4" data-testid="order-call"><CallButton of={{ order: o.id }} />{phoneHidden(o.customer_phone) && <ShowNumber of={{ order: o.id }} />}</div>}
      <StaffDataChecks issues={o.data_checks} who={`order ${o.number}`} ids={{ order: o.id, customer: o.customer_id }} remind={{ subject: "order", id: o.id }} />
      <nav aria-label="Sections of the order" className="flex flex-wrap gap-x-4 gap-y-2 font-body text-sm mb-6">{SECTIONS.map(([a, t]) => <a key={a} href={`#${a}`} className="underline">{t}</a>)}</nav>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <section id="items" className={box} aria-labelledby="h-items">
            <h2 id="h-items" className="text-xl mb-3">Items and artwork</h2>
            <OrderSummary order={o} />
            {o.status !== "new" && <p className="font-body text-sm mt-4"><a href={`/staff/orders/${o.id}/invoice`} download className="underline">Download the customer's invoice (PDF)</a></p>}
            {o.notes && <p className="font-body text-sm mt-4"><strong>Customer note:</strong> {o.notes}</p>}
            <DesignFiles items={o.items} designs={o.designs} />
          </section>
          <section id="proofs" className={box} aria-labelledby="h-proofs">
            <h2 id="h-proofs" className="text-xl mb-3">Proofs</h2>
            {waitingProof && <p className="font-body text-sm mb-3">Production starts when the customer approves a proof.{o.print_by ? ` To keep the delivery date, printing must start by ${longDay(o.print_by)}.` : ""}</p>}
            {o.proofs.length === 0 ? <p className="font-body text-sm mb-4">No proof sent yet.</p> : (
              <ol className="flex flex-col gap-3 mb-4 font-body text-sm">
                {o.proofs.map((p) => (
                  <li key={p.id} className="border-t border-brand-grey-dark pt-3">
                    <p><strong>Proof {p.version}</strong> <Badge s={p.status} /> {PROOF[p.status] ?? p.status}</p>
                    <p className="text-brand-black/70">Sent {when(p.sent_at ?? p.created_at)}{p.created_by_name ? ` by ${p.created_by_name}` : ""}{p.opened_at && p.status === "sent" ? `. Opened ${when(p.opened_at)}` : ""}{p.signed_at ? `. Signed ${when(p.signed_at)} by ${p.signed_name}` : ""}</p>
                    {p.note && <p className="whitespace-pre-line">{p.note}</p>}
                    {p.changes_note && <p className="text-brand-red">Changes asked: {p.changes_note}</p>}
                    <p className="flex flex-wrap gap-4"><a className="underline" href={file(p.document_id)} target="_blank" rel="noopener">Proof file</a>{p.signed_document_id && <a className="underline" href={file(p.signed_document_id)} target="_blank" rel="noopener">Signed approval</a>}{p.status === "approved" && !p.signed_document_id && <span className="text-brand-black/70">Signed copy is being made</span>}</p>
                  </li>
                ))}
              </ol>
            )}
            {mayProof ? <ProofUpload orderId={o.id} /> : <p className="font-body text-sm">{staff.role === "finance" ? "Production, Sales, Support and Admin send proofs." : "Proofs are sent before an order ships."}</p>}
          </section>
          <section id="fulfilment" className={box} aria-labelledby="h-fulfilment">
            <h2 id="h-fulfilment" className="text-xl mb-3">Print shops</h2>
            {!jobs || jobs.length === 0 ? <p className="font-body text-sm">{o.status === "new" ? "Each line goes to a print shop once the order is paid." : "No job yet."}</p> : (
              <ul className="flex flex-col gap-3 font-body text-sm" data-testid="order-jobs">
                {jobs.map((j) => (
                  <li key={j.id} className="border-t border-brand-grey-dark pt-3">
                    <p><Link href={`/staff/fulfilment/${j.id}`} className="underline font-semibold">Job {j.number}</Link> <Badge s={j.late ? "late" : j.status}>{JOB_STATUS[j.status] ?? j.status}</Badge>{j.issue && <span className="ml-2 text-brand-red">{JOB_ISSUE[j.issue] ?? j.issue}</span>}</p>
                    <p>{j.item}</p>
                    <p className="text-brand-black/70">{j.shop_name ?? "No shop yet"}{j.provider_name ? `, blanks from ${j.provider_name}` : ""}{j.ship_due ? `. Ship by ${longDay(j.ship_due)}` : ""}{j.tracking ? `. ${j.carrier ?? ""} ${j.tracking}` : ""}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <OrderChangeCard id={o.id} view={o.change} lines={askLines} address={o.shipping_address} may={mayPrice} box={box} />
          <section id="price" className={box} aria-labelledby="h-price">
            <h2 id="h-price" className="text-xl mb-3">Price</h2>
            {o.charges.length === 0 ? <p className="font-body text-sm">Nothing was added or taken off after the order was made.</p> : (
              <ul className="flex flex-col gap-3 font-body text-sm" data-testid="order-charges">
                {o.charges.map((c) => (
                  <li key={c.id} className="border-t border-brand-grey-dark pt-3 flex flex-col gap-2">
                    <p className="flex justify-between gap-4"><span className="min-w-0 break-words"><strong>{c.what}</strong><br /><span className="text-brand-black/70">{when(c.at)}, before tax</span></span><span className="whitespace-nowrap">{c.amount_cents < 0 ? "-" : ""}{cad(Math.abs(c.amount_cents))}</span></p>
                    {mayPrice && o.price_open && <Act action="order_charge" label="Take it back" tone="plain" fields={{ id: o.id, do: "remove", charge: c.id }} done="Taken back. The order has its old price for this again."><Tell /></Act>}
                  </li>))}
              </ul>
            )}
            {o.untold && <div className="mt-4"><p role="note" className="font-body text-sm mb-2">The customer was not emailed about the last change of price.</p>{mayPrice && !["cancelled", "refunded"].includes(o.status) && <Act action="order_charge" label="Email the new price now" fields={{ id: o.id, do: "tell" }} done="Sent. The customer has the new price by email." />}</div>}
            {mayPrice && (o.price_open ? <div className="mt-4 border-t border-brand-grey-dark pt-4" data-testid="change-price">
              <Act action="order_charge" guide="order-price-change" label="Change the price" fields={{ id: o.id }} done="The order has its new price.">
                <label className="font-body text-sm">What changes<br /><select name="do" defaultValue="add" className={input}><option value="add">Add a charge</option><option value="less">Take money off</option></select></label>
                <label className="font-body text-sm">Amount before tax ($)<br /><input name="amount" inputMode="decimal" autoComplete="off" required maxLength={12} className={`${input} w-40`} /></label>
                <label className="font-body text-sm basis-full">What it is for (the customer reads it)<br /><input name="what" required minLength={3} maxLength={200} autoComplete="off" placeholder="Back print added on 24 pieces" className={`${input} w-full`} /></label>
                <label className="font-body text-sm basis-full">Message in the email (optional)<br /><textarea name="message" maxLength={1000} className={`${input} w-full h-20 py-2`} /></label>
                <Tell />
              </Act>
              <p className="font-body text-sm mt-3 text-brand-black/70">Tax follows the amount. What the customer still owes gets a Pay button on their order. Money that comes back waits as a To do for Finance: nothing is refunded by itself.</p>
            </div> : <p className="font-body text-sm mt-3">{["cancelled", "refunded"].includes(o.status) ? "This order is closed, so its price stays as it is." : "A print shop's own store sold this order. Change its quote while it is not paid, or make a new quote."}</p>)}
          </section>
          <section id="payment" className={box} aria-labelledby="h-payment">
            <h2 id="h-payment" className="text-xl mb-3">Payment</h2>
            <p className="font-body text-sm mb-3">Total {cad(o.total_cents)}. Paid {cad(o.paid_cents)}{o.refunded_cents > 0 ? `. Refunded ${cad(o.refunded_cents)}` : ""}.{o.status === "new" ? " Waiting for payment." : ""}{o.status !== "new" && o.owed_cents > 0 ? ` Still to pay: ${cad(o.owed_cents)}.` : ""}{o.held ? ` ${HELD_WORDS}` : ""}{o.credit_cents > 0 ? ` ${cad(o.credit_cents)} goes back to the customer: it waits as a To do for Finance.` : ""}</p>
            {o.refund_suggestion && o.paid_cents > o.refunded_cents && !["cancelled", "refunded"].includes(o.status) && <p className="font-body text-sm mb-3" data-testid="refund-suggestion">If the customer cancels now ({o.refund_suggestion.stage.replace("_", " ")}), the refund settings suggest giving back {o.refund_suggestion.pct}%: {cad(o.refund_suggestion.cents)}. A printing fault is a problem report instead (a reprint or a full refund).</p>}
            {o.payments.length === 0 ? <p className="font-body text-sm">No payment yet.</p> : (
              <table className="w-full font-body text-sm"><caption className="sr-only">Payments and refunds</caption>
                <thead><tr className="text-left"><th scope="col" className="py-1">When</th><th scope="col">What</th><th scope="col" className="text-right">Amount</th></tr></thead>
                <tbody>{o.payments.map((p) => <tr key={p.id} className="border-t border-brand-grey-dark"><td data-l="When" className="py-1">{when(p.at)}</td><td data-l="What" className="break-words">{payWhat(p)}{p.back_at && <span className="block text-brand-black/70">{backWords(p, when(p.back_at))}</span>}</td><td data-l="Amount" className="text-right">{p.back_at ? <s>{cad(p.amount_cents)}</s> : <>{p.kind === "refund" ? "-" : ""}{cad(p.amount_cents)}</>}</td></tr>)}</tbody>
              </table>
            )}
            {o.extra_payments.map((x) => <div key={x.id} className="mt-3 font-body text-sm" data-testid="extra-payment"><p className={extraLeft(x) > 0 ? "text-brand-red" : "text-brand-black/70"}>{extraWords(x)}</p>
              {mayPay && x.method === "etransfer" && extraLeft(x) > 0 && <div className="mt-3 flex flex-col gap-4">
                <Act action="extra_payment_act" guide="order-extra-back" label={EXTRA.back} fields={{ id: o.id, extra: x.id, do: "back" }} done="Recorded."><PayFields amount={`Amount sent back ($), at most ${cad(extraLeft(x))}`} /><label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="sent" required className="w-5 h-5" />{EXTRA.sent}</label></Act>
                <Act action="extra_payment_act" guide="order-extra-credit" label={EXTRA.credit} tone="plain" fields={{ id: o.id, extra: x.id, do: "credit" }} done="Credited."><label>Order of the same customer<br /><input name="to" required maxLength={12} autoComplete="off" placeholder="Z-10001" className={`${input} w-40`} /></label></Act>
              </div>}
              {mayPay && extraUndo(x) && <details className="mt-3" data-testid="extra-mistake"><summary className="underline cursor-pointer min-h-11 flex items-center">{EXTRA.mistake}</summary><Act action="extra_payment_act" guide="order-extra-mistake" label="Take it off the list" tone="plain" fields={{ id: o.id, extra: x.id, do: "mistake" }} done="Taken off." ask={EXTRA.mistakeAsk}><label className="basis-full">{EXTRA.mistakeWhy}<br /><input name="reason" required minLength={5} maxLength={300} autoComplete="off" className={`${input} w-full`} /></label></Act></details>}</div>)}
            {mayPay && o.owed_cents > 0 && <div className="mt-4" data-testid="record-payment">{o.etransfer_answer && <p className="font-body text-sm mb-3">Security answer to accept the e-Transfer: <strong className="break-words" data-testid="etransfer-answer">{o.etransfer_answer}</strong></p>}<Act action="order_payment" guide="order-payment-record" label="Record an e-Transfer" fields={{ id: o.id, do: "payment" }} done="Payment recorded."><PayFields amount={`Amount received ($), ${cad(o.owed_cents)} is owed`} /><label className="font-body text-sm flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="accepted" required className="w-5 h-5" />I accepted it and the money is in the bank account</label><label className="font-body text-sm flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="anyway" className="w-5 h-5" />Record it anyway: another e-Transfer of the same amount</label><label className="font-body text-sm flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="over" className="w-5 h-5" />{EXTRA.overTick}</label></Act>
              {o.etransfer_answer && <details className="mt-3 font-body text-sm" data-testid="etransfer-declined"><summary className="underline cursor-pointer min-h-11 flex items-center">The e-Transfer did not work</summary><Act action="order_etransfer_declined" guide="order-etransfer-declined" label="Tell the customer" fields={{ id: o.id }} done="Sent. The customer reads why and what is still to pay."><label className="basis-full">What went wrong (the customer reads it)<br /><input name="reason" required minLength={5} maxLength={300} autoComplete="off" placeholder="The security answer was wrong" className={`${input} w-full`} /></label></Act></details>}</div>}
            {mayPay && o.status !== "new" && o.owed_cents <= 0 && <details className="mt-3 font-body text-sm" data-testid="payment-again"><summary className="underline cursor-pointer min-h-11 flex items-center">{EXTRA.again}</summary>
              <p className="mb-3">This order needs no more money. Record it and it is kept apart, with one To do to give it back or credit it. The order stays as it is.</p>
              <Act action="order_payment" guide="order-payment-again" label="Put it aside" tone="plain" fields={{ id: o.id, do: "payment" }} done="Recorded. A To do for Finance waits until it went back."><PayFields amount="Amount received ($)" />
                <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="accepted" required className="w-5 h-5" />I accepted it and the money is in the bank account</label>
                <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="over" required className="w-5 h-5" />{EXTRA.againTick}</label></Act></details>}
            {mayPay && o.status !== "new" && o.etransfer_cents > 0 && <div className="mt-4" data-testid="record-refund">{refundWarning(o) && <p className="font-body text-sm mb-3" data-testid="refund-warning">{refundWarning(o)}</p>}<Act action="order_payment" guide="order-refund-record" label="Record a refund sent" tone="plain" fields={{ id: o.id, do: "refund" }} done="Refund recorded."><PayFields amount={`Amount sent back ($), at most ${cad(o.etransfer_cents)}`} /></Act></div>}
            {mayPay && o.status !== "new" && o.gift_cents > 0 && <div className="mt-4 font-body text-sm" data-testid="gift-back"><p className="mb-3">{GIFT_BACK.what(o.gift_cents)}</p><Act action="gift_card_back" label={GIFT_BACK.label} tone="plain" fields={{ id: o.id, was: String(o.gift_cents) }} ask={GIFT_BACK.ask}>
              <label>{GIFT_BACK.amount(o.gift_cents)}<br /><input name="amount" inputMode="decimal" autoComplete="off" required maxLength={12} className={`${input} w-40`} /></label></Act></div>}
            {mayPay && fixable(o).length > 0 && <details className="mt-3 font-body text-sm" data-testid="payment-fix"><summary className="underline cursor-pointer min-h-11 flex items-center">Put an e-Transfer right</summary>
              <p className="mb-3">It says so on the order and in the books. No money moves. The customer gets an email. Leave the order and the amount empty to take the payment off this order.</p>
              <Act action="order_payment_fix" guide="order-payment-fix" label="Put it right" tone="plain" fields={{ id: o.id }} ask="Take this payment off the order as it is written now?">
                <label>Payment<br /><select name="payment_id" required className={`${input} max-w-full`}>{fixable(o).map((p) => <option key={p.id} value={p.id}>{fixWords(p, o.extra_payments)}</option>)}</select></label>
                <label>Move it to order<br /><input name="to" maxLength={12} autoComplete="off" placeholder="Z-10001" className={`${input} w-40`} /></label>
                <label>Right amount ($)<br /><input name="amount" inputMode="decimal" maxLength={12} autoComplete="off" className={`${input} w-40`} /></label>
                <label className="basis-full">Why (staff read it)<br /><input name="reason" required minLength={5} maxLength={300} autoComplete="off" className={`${input} w-full`} /></label>
              </Act></details>}
            <p className="font-body text-sm mt-3 text-brand-black/70">{PAY_WORDS}</p>
          </section>
          <section id="shipping" className={box} aria-labelledby="h-shipping">
            <h2 id="h-shipping" className="text-xl mb-3">Shipping</h2>
            <p className="font-body text-sm">{[o.shipping_address.line1, o.shipping_address.line2, o.shipping_address.city, o.shipping_address.province, o.shipping_address.postal_code].filter(Boolean).join(", ")}</p>
            {o.tracking && <p className="font-body text-sm mt-2">Tracking: {o.tracking}</p>}
            {o.documents.length > 0 && <><h3 className="text-lg mt-4 mb-2">Documents</h3><ul className="font-body text-sm flex flex-col gap-1">{o.documents.map((d) => <li key={d.id}><a className="underline" href={file(d.id)} target="_blank" rel="noopener">{d.filename ?? d.kind}</a> <span className="text-brand-black/70">{when(d.created_at)}</span></li>)}</ul></>}
          </section>
        </div>
        <aside className="flex flex-col gap-6">
          <section className={box}>
            <h2 className="text-xl mb-3">Move the order</h2>
            {!mayMove ? <p className="font-body text-sm">Production and Admin move orders along. You can add notes.</p> : o.next.length === 0 ? <p className="font-body text-sm">This order is at the end of its flow.</p> : (
              <div className="flex flex-col gap-3">
                {o.next.map((s) => (
                  <Act key={s} action="order_status" guide="order-status-move" label={`Mark ${STATUS_LABEL[s]?.toLowerCase()}`} tone={s === "cancelled" ? "plain" : "red"} ask={s === "cancelled" ? `Cancel order ${o.number}? This cannot be undone.` : undefined} fields={{ id: o.id, status: s }} done={`Order is now ${STATUS_LABEL[s]?.toLowerCase()}.`}>
                    {s === "shipped" && <label className="font-body text-sm">Tracking number<br /><input name="tracking" className={input} /></label>}
                  </Act>
                ))}
              </div>
            )}
            {mayMove && <StepFix of="order" id={o.id} steps={fixSteps(o.status, jobs ?? [])} />}
            {mayMove && ["shipped", "delivered"].includes(o.status) && fixSteps(o.status, jobs ?? []).length === 0 && <p className="font-body text-sm mt-3 text-brand-black/70">{STEP_FIX.jobs}</p>}
          </section>
          <div id="messages" className="flex flex-col gap-6 scroll-mt-24">
            <EmailCard fields={{ order: o.id }} phone={["delivered", "cancelled", "refunded"].includes(o.status) ? null : o.customer_phone} />
            <RecordMail staff={staff} order={o.id} />
            <TextBox staff={staff} kind="order" id={o.id} hasPhone={!!o.customer_phone} name={o.customer_name} number={o.number} replies={replies} />
            <section className={box}>
              <h2 className="text-xl mb-3">Notes and history</h2>
              <Act action="order_note" guide="order-note-add" label="Add note" tone="plain" fields={{ id: o.id }} done="Note added."><label className="font-body text-sm basis-full">Note<br /><textarea name="note" data-guide="order-note" className={`${input} w-full h-20 py-2`} maxLength={2000} /></label></Act>
              <ol className="mt-4 flex flex-col gap-2 font-body text-sm">
                {o.events.map((e, i) => <li key={i} className="border-t border-brand-grey-dark pt-2"><span className="text-brand-black/70">{when(e.at)}{e.by ? `, ${e.by}` : ""}</span><br />{e.kind === "note" ? e.note : `${e.kind.replace(/_/g, " ")}${e.to ? `: ${STATUS_LABEL[e.to] ?? e.to}` : ""}${e.note ? ` (${e.note})` : ""}`}</li>)}
              </ol>
            </section>
          </div>
        </aside>
      </div>
    </>
  );
}
