import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailCard } from "@/features/staff/EmailCard";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { HistoryPanel } from "@/features/staff/ClientPanels";
import "@almash/kit/inbox/inbox.css";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { CallButton } from "@/features/staff/CallButton";
import { ShowNumber } from "@/features/staff/ShowNumber";
import { Calls } from "@/features/staff/Calls";
import { KIND, phoneHidden, phoneWords } from "@/features/staff/leads";
import { INVOICE_STATE, INVOICE_TONE } from "@/features/money/written-invoice";
import { Listed } from "@almash/kit/list/listed";
import { customerTotals, alsoOpens, MAIL_BACK, MERGE, REMOVAL, twinWords, removalWords, VIEW_AS, waitsFor, type CustomerPage } from "@/features/customers/page-data";
import { cad, orderLabel } from "@/features/orders/OrderSummary";
import { CLAIM_KIND, CLAIM_STATUS } from "@/features/shop/claims";

export const metadata = { title: "Customer" };
const box = "bg-white border border-brand-grey-dark p-5 min-w-0";
const line = "border-t border-brand-grey-dark py-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1";

// One customer: what they ordered, asked for and said, in one place, with the next thing to do beside it.
export default async function StaffCustomer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  const c = /^[0-9a-f-]{36}$/.test(id) ? await read<CustomerPage>(staff, "staff_read", "customer", { id }) : null;
  if (!c) notFound();
  const t = customerTotals(c), mayQuote = ["admin", "sales", "support"].includes(staff.role), mayRemove = ["admin", "support"].includes(staff.role);
  const list = (title: string, empty: string, rows: React.ReactNode[]) => <section className={box}><h2 className="text-xl mb-2">{title}</h2>{rows.length === 0 ? <p className="font-body text-sm">{empty}</p> : <Listed id={`customer-${title.toLowerCase()}`} order="newest"><ul className="font-body text-sm">{rows}</ul></Listed>}</section>;
  return (
    <>
      <Live topics={["orders", "leads", "quotes", "claims"]} />
      <p className="font-body text-sm mb-3"><Link href="/staff/customers" className="underline">All customers</Link></p>
      <PageHead title={c.name ?? c.email} purpose={[c.email, phoneWords(c.phone), `customer since ${when(c.created_at)}`].filter(Boolean).join(", ")} />
      <p className="font-body mb-4" data-testid="customer-totals"><strong>{t.paidOrders}</strong> paid {t.paidOrders === 1 ? "order" : "orders"}, <strong>{cad(t.paidCents)}</strong> after refunds{t.openClaims > 0 ? <>, <strong className="text-brand-red">{t.openClaims} open {t.openClaims === 1 ? "problem" : "problems"}</strong></> : null}.</p>
      {c.mail_back && <p role="status" className="font-body bg-white border-l-4 border-brand-red p-4 mb-4">{MAIL_BACK}</p>}
      {c.removal && <section className={`${box} mb-6 border-l-4 border-l-brand-red`} aria-labelledby="removal-h"><h2 id="removal-h" className="text-xl mb-2">{REMOVAL.title}</h2>
        <p className="font-body text-sm mb-3">{removalWords(c.removal)}</p>
        {c.removal.waits.length === 0 && mayRemove && <Act action="customer_remove" label="Remove the account" fields={{ id: c.id }} ask={REMOVAL.ask} />}
        {!mayRemove && <p className="font-body text-sm">Support or an Admin removes it.</p>}</section>}
      {mayQuote && <p className="mb-6"><Link data-bm="sm" href={`/staff/quotes/new?customer=${c.id}`} className="inline-flex items-center h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">New quote</Link></p>}
      {["admin", "finance"].includes(staff.role) && <p className="mb-6"><Link data-bm="sm" href={`/staff/invoices/new?who=${c.id}`} className="inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">New invoice</Link></p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 flex flex-col gap-6 min-w-0">
          {mayQuote && <section className={box} aria-labelledby="history-h"><div className="flex flex-wrap items-center justify-between gap-2 mb-2"><h2 id="history-h" className="text-xl">Conversation and history</h2><Link href={`/staff/inbox?c=customer:${c.id}`} className="underline font-body text-sm inline-flex items-center min-h-11">Open in the inbox</Link></div><HistoryPanel person={`customer:${c.id}`} /></section>}
          {list("Orders", "No order yet.", c.orders.map((o) => <li key={o.id} className={line}><span className="min-w-0"><Link href={`/staff/orders/${o.id}`} className="underline font-semibold">{o.number}</Link> <Badge s={o.held ? "new" : o.status}>{orderLabel(o)}</Badge><span className="block break-words">{o.items}</span></span><span className="text-right">{cad(o.total_cents)}<span className="block text-brand-black/70">{when(o.created_at)}</span></span></li>))}
          {c.claims.length > 0 && list("Problems", "", c.claims.map((k) => <li key={k.id} className={line}><Link href={`/staff/claims/${k.id}`} className="underline font-semibold">{k.number}</Link><span>{CLAIM_KIND[k.kind] ?? k.kind}, {CLAIM_STATUS[k.status] ?? k.status}</span></li>))}
          {c.reviews.length > 0 && list("Reviews", "", c.reviews.map((r, i) => <li key={i} className={line}><span className="min-w-0 break-words"><strong>{r.rating} of 5</strong>{r.comment ? `: ${r.comment}` : ""}</span><span className="text-brand-black/70">{when(r.created_at)}</span></li>))}
        </div>
        <aside className="flex flex-col gap-6 min-w-0">
          <section className={box}><h2 className="text-xl mb-2">Notes</h2>
            <Act action="customer_note" label="Save" tone="plain" fields={{ id: c.id }} done="Saved."><label className="font-body text-sm basis-full">Only staff see this<br /><textarea name="notes" defaultValue={c.notes ?? ""} maxLength={2000} className="w-full h-24 px-3 py-2 border border-brand-grey-dark bg-white" /></label>
              <label className="font-body text-sm basis-full">Who writes to them<br /><select name="person_only" defaultValue={String(c.person_only)} className="w-full h-11 px-3 border border-brand-grey-dark bg-white"><option value="false">The team and automatic messages</option><option value="true">Only a person on the team</option></select></label>
              <p className="font-body text-xs text-brand-black/70 basis-full">With only a person: no news, no reminders and no agent. What they must know about an order still goes.</p></Act></section>
          {mayQuote && c.phone && <section className={box}><h2 className="text-xl mb-3">Call</h2><div className="flex flex-col gap-3"><CallButton of={{ customer: c.id }} />{phoneHidden(c.phone) && <ShowNumber of={{ customer: c.id }} />}</div></section>}
          {mayQuote && c.phone && <Calls staff={staff} of={{ customer: c.id }} />}
          {mayQuote && <EmailCard fields={{ customer: c.id }} phone={c.phone} />}
          {c.invoices.length > 0 && list("Invoices", "", c.invoices.map((v) => <li key={v.id} className={line}><span><Link href={`/staff/invoices/${v.id}`} className="underline font-semibold">{v.number ?? "Draft"}</Link> <Badge s={INVOICE_TONE[v.state]}>{INVOICE_STATE[v.state]}</Badge></span><span>{cad(v.total_cents)}</span></li>))}
          {list("Quotes", "No quote yet.", c.quotes.map((q) => <li key={q.id} className={line}><span><Link href={`/staff/quotes/${q.id}`} className="underline font-semibold">{q.number}</Link> <Badge s={q.status} /></span><span>{cad(q.total_cents)}</span></li>))}
          {list("Requests", "No request yet.", c.leads.map((l) => <li key={l.id} className={line}><span className="min-w-0"><Link href={`/staff/leads/${l.id}`} className="underline font-semibold">{KIND[l.kind] ?? l.kind}</Link> <Badge s={l.status} />{l.message && <span className="block break-words">{l.message}</span>}</span><span className="text-brand-black/70">{when(l.created_at)}</span></li>))}
          {mayRemove && !c.removal && <section id="merge" className={`${box} font-body text-sm`} aria-labelledby="merge-h" data-testid="customer-merge"><h2 id="merge-h" className="text-xl mb-2">{MERGE.title}</h2>
            {c.emails.map((e) => <div key={e.email} className="mb-3"><p className="break-words mb-1">{alsoOpens(e)}.</p><Act action="customer_merge" label={MERGE.drop} tone="plain" ask={MERGE.dropAsk} fields={{ id: c.id, do: "drop_email", email: e.email }} /></div>)}
            {c.joins.map((j) => <div key={j.email} className="mb-3" data-testid="merge-waits"><p className="break-words mb-1">{waitsFor(j)}.</p><Act action="customer_merge" label={MERGE.stop} tone="plain" fields={{ id: c.id, do: "drop_email", email: j.email }} /></div>)}
            {c.twins.length > 0 && <ul className="mb-3 list-disc pl-5">{c.twins.map((x) => <li key={x.id} className="break-words"><Link className="underline" href={`/staff/customers/${x.id}`}>{twinWords(x)}</Link></li>)}</ul>}
            <p className="mb-3">{MERGE.what}</p>
            <Act action="customer_merge" guide="customer-merge" label={MERGE.button} tone="plain" fields={{ id: c.id }} keep={`merge-${c.id}`}>
              <label className="basis-full">{MERGE.email}<br /><input name="email" type="email" required maxLength={200} autoComplete="off" defaultValue={c.twins.length === 1 ? c.twins[0]!.email : ""} className="w-full h-11 px-3 border border-brand-grey-dark bg-white" /></label>
              <label className="basis-full">What to do<br /><select name="do" defaultValue="look" className="w-full h-11 px-3 border border-brand-grey-dark bg-white">{MERGE.ways.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="sure" className="w-5 h-5" />{MERGE.sure}</label>
            </Act></section>}
          {staff.role === "admin" && <section id="view-as" className={`${box} font-body text-sm`} aria-labelledby="view-h" data-testid="customer-view"><h2 id="view-h" className="text-xl mb-2">{VIEW_AS.title}</h2><p className="mb-3">{VIEW_AS.what}</p>
            <form method="post" action="/api/staff/view-as" target="_blank" className="flex flex-col gap-3"><input type="hidden" name="id" value={c.id} /><label>{VIEW_AS.reason}<br /><input name="reason" required minLength={3} maxLength={300} autoComplete="off" className="w-full h-11 px-3 border border-brand-grey-dark bg-white" /></label>
              <button data-bm="sm" className="self-start inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">{VIEW_AS.button}</button></form></section>}
        </aside>
      </div>
    </>
  );
}
