import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceForm, InvoiceMove } from "@/features/money/InvoiceForm";
import { InvoicePaper } from "@/features/money/InvoicePaper";
import { EVENT_WORDS, HOW_PAID, INVOICE_STATE, INVOICE_TONE, type InvoiceStart, type StaffInvoice } from "@/features/money/written-invoice";
import { cad } from "@/features/orders/OrderSummary";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { Badge, Card, Kv, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { longDay } from "@/lib/clock";
import { setting } from "@/server/settings";

export const metadata = { title: "Invoice" };
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const tick = "font-body text-sm flex items-center gap-2 min-h-11 basis-full";
const ref = <label className="font-body text-sm">Reference the bank shows<br /><input name="reference" required minLength={3} maxLength={60} autoComplete="off" className={input} /></label>;
const how = <label className="font-body text-sm">How<br /><select name="how" className={input}>{HOW_PAID.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>;

// One invoice without an order: write it, send it, record what comes in, credit it, give money back or make it void.
// Sales and Support read it. The database checks every step again.
export default async function StaffInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const staff = await needStaff(), { id } = await params;
  const i = /^[0-9a-f-]{36}$/.test(id) ? await read<StaffInvoice>(staff, "staff_read", "invoice", { id }) : null;
  if (!i) notFound();
  const may = ["admin", "finance"].includes(staff.role), draft = i.status === "draft", open = i.status === "sent" && i.balance_cents > 0, back = i.balance_cents < 0, held = i.paid_cents > i.refunded_cents;
  const start = draft && may ? await read<InvoiceStart>(staff, "staff_read", "invoice_start") : null;
  const site = draft ? null : await setting<{ origin?: string }>("site").catch(() => null), f = { id: i.id };
  return (
    <>
      <Live topics={["money"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/invoices" className="underline">All invoices</Link></p>
      <PageHead title={i.number ? `Invoice ${i.number}` : "Draft invoice"} kicker={<Badge s={INVOICE_TONE[i.state]}>{INVOICE_STATE[i.state]}</Badge>} purpose={`For ${[i.name, i.company].filter(Boolean).join(", ")}, ${i.email}`}>
        <a data-bm="sm" download href={`/staff/invoices/${i.id}/pdf`} className="inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">PDF</a>
        {may && !draft && <InvoiceMove id={i.id} what="copy" label="Copy as a draft" />}
      </PageHead>
      {i.bounced && <p role="status" className="font-body bg-white border-l-4 border-brand-red p-4 mb-4">Our emails to this address do not arrive. Send the invoice to another one.</p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          <InvoicePaper i={i} />
          {start && <Card title="Change the draft"><InvoiceForm key={`${i.total_cents}-${i.lines.length}`} id={i.id} today={start.today} provinces={start.provinces} initial={{ name: i.name, company: i.company ?? "", email: i.email, address: i.address ?? "", province: i.province, due_on: i.due_on < start.today ? start.due_on : i.due_on, po: i.po ?? "", note: i.note ?? "", no_tax_why: i.no_tax_why ?? "",
            lines: i.lines.length ? i.lines.map((l) => ({ what: l.what, qty: String(l.qty), price: (l.unit_cents / 100).toFixed(2) })) : [{ what: "", qty: "1", price: "" }] }} /></Card>}
          {i.events.length > 0 && <Card title="What happened"><ul className="font-body text-sm flex flex-col gap-3" data-testid="invoice-events">{i.events.map((e) => (
            <li key={e.id} className="border-t border-brand-grey-dark pt-2"><strong>{EVENT_WORDS[e.kind]}</strong> {cad(e.amount_cents)}{e.undone ? " (taken off)" : ""}{e.ref ? `, reference ${e.ref}` : ""}{e.bank ? ", proved by the bank email" : ""}
              <span className="block text-brand-black/70">{[when(e.at), e.by, e.note].filter(Boolean).join(", ")}</span>
              {may && e.kind === "payment" && !e.undone && !e.bank && <details className="mt-1"><summary className="cursor-pointer underline min-h-11 flex items-center">It never arrived</summary><Act action="invoice_act" label="Take it off" tone="plain" fields={{ ...f, do: "mistake", event: e.id }} ask="Take this payment off? The customer gets an email that says so."><label className="font-body text-sm">What happened<br /><input name="reason" required minLength={5} maxLength={300} className={input} /></label></Act></details>}
            </li>))}</ul></Card>}
        </div>
        <aside className="flex flex-col gap-6 min-w-0">
          {may && draft && <Card title="Send it" tone="next"><p className="font-body text-sm mb-3">{i.total_cents > 0 ? `${i.email} gets the invoice of ${cad(i.total_cents)} with a link to pay. After that it does not change any more.` : "Add a line with a price first."}</p>
            {i.total_cents > 0 && <Act action="invoice_act" label="Send the invoice" fields={{ ...f, do: "send" }} ask={`Send this invoice of ${cad(i.total_cents)} to ${i.email}?`} />}
            <div className="mt-3"><InvoiceMove id={i.id} what="discard" label="Throw the draft away" ask="Throw this draft away?" /></div></Card>}
          {may && back && <Card title={`Give back ${cad(-i.balance_cents)}`} tone="next"><p className="font-body text-sm mb-3">Send it from the bank first. Nothing is sent from here.</p>
            <Act action="invoice_act" label="Record it" fields={{ ...f, do: "refund" }}><label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" defaultValue={(-i.balance_cents / 100).toFixed(2)} className={`${input} w-32`} /></label>{how}{ref}<label className={tick}><input type="checkbox" name="sent" required className="h-5 w-5" />The money left the bank account</label></Act></Card>}
          {may && i.status === "sent" && <Card title="Record a payment"><p className="font-body text-sm mb-3">{open ? `${cad(i.balance_cents)} is open. Accept the e-Transfer at the bank first. The customer gets a receipt.` : "Nothing is open. Use this only when more money came in."}</p>
            <Act action="invoice_act" label="Record the payment" tone={open ? "red" : "plain"} fields={{ ...f, do: "payment" }}><label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required defaultValue={open ? (i.balance_cents / 100).toFixed(2) : ""} className={`${input} w-32`} /></label>{how}{ref}
              <label className={tick}><input type="checkbox" name="accepted" required className="h-5 w-5" />The money is in the bank account</label>
              <details className="basis-full font-body text-sm"><summary className="cursor-pointer underline min-h-11 flex items-center">Something is different</summary><label className={tick}><input type="checkbox" name="over" className="h-5 w-5" />More than is owed: the rest goes back</label><label className={tick}><input type="checkbox" name="anyway" className="h-5 w-5" />Record it anyway: it is not the one in the bank email</label><label className={tick}><input type="checkbox" name="another" className="h-5 w-5" />It is another cheque with this number</label></details></Act>
            {i.answer && <p className="font-body text-xs mt-3">The customer was given this answer for the bank&apos;s security question: {i.answer}</p>}</Card>}
          {may && i.status === "sent" && <Card title="Due day and reminders">
            <Kv rows={[["Due", longDay(i.due_on)], ["Last reminder", when(i.reminded_at) || "None yet"]]} />
            <div className="flex flex-col gap-4 mt-3">{open && <Act action="invoice_act" label="Send a reminder now" tone="plain" fields={{ ...f, do: "remind" }} ask={`Email ${i.email} that ${cad(i.balance_cents)} is still to pay?`} />}
              <Act action="invoice_act" label="Move the due day" tone="plain" fields={{ ...f, do: "due" }}><label className="font-body text-sm">Pay by<br /><input type="date" name="due_on" required defaultValue={i.due_on} className={input} /></label></Act>
              <Act action="invoice_act" label="Send the invoice again" tone="plain" fields={{ ...f, do: "resend" }}><label className="font-body text-sm">To<br /><input type="email" name="email" required defaultValue={i.email} maxLength={254} className={input} /></label></Act></div></Card>}
          {may && i.status === "sent" && <Card title="Credit or void"><div className="flex flex-col gap-5">
            {i.total_cents > i.credited_cents && <Act action="invoice_act" label="Give a credit" tone="plain" fields={{ ...f, do: "credit" }} ask="Give this credit? The customer gets an email."><label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required className={`${input} w-32`} /></label><label className="font-body text-sm">What for (the customer reads it)<br /><input name="reason" required minLength={5} maxLength={300} className={input} /></label></Act>}
            {held ? <p className="font-body text-sm">Money is on this invoice, so it cannot be void. Credit it, then send the money back.</p>
              : <Act action="invoice_act" label="Make it void" tone="plain" fields={{ ...f, do: "void" }} ask="Make this invoice void? The customer gets an email. This cannot be taken back."><label className="font-body text-sm">Why (the customer reads it)<br /><input name="reason" required minLength={5} maxLength={300} className={input} /></label></Act>}</div></Card>}
          <Card title="About it"><Kv rows={[["Made by", i.by], ["Made", when(i.created_at)], ["Sent", when(i.sent_at)], ["Void since", when(i.voided_at)], ["Customer", i.customer_id ? <Link key="c" className="underline" href={`/staff/customers/${i.customer_id}`}>Open their page</Link> : "No account with this email"],
            ...(draft ? [] : [["Customer page", <a key="p" className="underline break-all" href={`${site?.origin ?? ""}/invoice/${i.token}`} target="_blank" rel="noreferrer">Open what they see</a>] as [string, React.ReactNode]])]} /></Card>
        </aside>
      </div>
    </>
  );
}
