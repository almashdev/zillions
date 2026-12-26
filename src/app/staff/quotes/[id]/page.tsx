import Link from "next/link";
import { notFound } from "next/navigation";
import { SaidOnce } from "@almash/kit/ui/said";
import { QuoteForm } from "@/features/quotes/QuoteForm";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { Badge, Card, Kv, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { phoneWords } from "@/features/staff/leads";
import { cad } from "@/features/orders/OrderSummary";
import { SAVED } from "@/server/quote-payload";
import type { StaffQuote } from "@/server/quotes";

export const metadata = { title: "Quote" };
const METHOD: Record<string, string> = { screen_print: "Screen printing", embroidery: "Embroidery", dtf: "DTF transfer", dtg: "DTG print" };

export default async function StaffQuote({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ said?: string }> }) {
  const [{ id }, { said }] = await Promise.all([params, searchParams]);
  const staff = await needStaff();
  const q = /^[0-9a-f-]{36}$/.test(id) ? await read<StaffQuote>(staff, "staff_read", "quote", { id }) : null;
  if (!q) notFound();
  const open = q.status === "draft" || q.status === "sent";
  // closed, or approved with an order that was cancelled: it can go out again. Approved and not paid: its order follows a change.
  const closed = !open && (q.status !== "approved" || q.order_status === "cancelled");
  const change = open || closed || q.order_open;
  return (
    <>
      <Live topics={["quotes", "orders"]} />
      {said && Object.hasOwn(SAVED, said) && <SaidOnce text={SAVED[said as keyof typeof SAVED]} params={["said"]} className="font-body text-sm mb-3" />}
      <p className="font-body text-sm mb-3"><Link href="/staff/quotes" className="underline">All quotes</Link>{q.lead_id && <> · <Link href={`/staff/leads/${q.lead_id}`} className="underline">The lead</Link></>}</p>
      <PageHead title={`Quote ${q.number}`} kicker={<Badge s={q.status} />} purpose={`${q.customer_name}, ${q.email}${q.phone ? `, ${phoneWords(q.phone)}` : ""}`}>
        {/* one form for every state, so its answer ("Sent...") stays on screen when the page refreshes to the sent state */}
        {(open || closed) && <Act action="quote_send" guide="quote-send" label={closed ? "Send it again" : q.status === "draft" ? "Send to the customer" : "Send the email again"} tone={q.status === "sent" ? "plain" : "red"} fields={{ id: q.id }} done={closed ? "Sent. The customer can approve it again." : q.status === "draft" ? "Sent. The customer has the link by email." : "Sent again."} />}
      </PageHead>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2">
          {q.untold && <p role="note" className="font-body text-sm bg-white border border-brand-red p-4 mb-4">The customer was not emailed about the last change. Press Send the email again to send it.</p>}
          {q.asked_again && <p role="note" className="font-body text-sm bg-white border border-brand-red p-4 mb-4">The customer asks for this quote again. Send it as it is, or change it first.</p>}
          {change ? (
            <Card title={q.status === "draft" ? "Change the draft" : "Change the quote"}>
              {q.status !== "draft" && <p className="small mb-4">{q.order_open ? "The customer approved this quote and has not paid. Its order takes the new price; the other lines keep theirs." : "The customer keeps the same link. It shows the new price at once, and the old price can no longer be approved."}</p>}
              <QuoteForm key={q.version} id={q.id} state={q.status === "draft" ? "draft" : q.order_open ? "approved" : closed ? "closed" : "sent"} defaults={{ valid_days: q.valid_days }} initial={{ lines: q.lines, discount_cents: q.discount_cents, valid_days: q.valid_days, note: q.note, speed_tier: q.speed_tier }} />
            </Card>
          ) : (
            <Card title="Lines">
              <div className="adm-scroll" tabIndex={0}><table className="adm-table"><thead><tr><th>Item</th><th>Method</th><th className="num">Pieces</th><th className="num">Each</th><th className="num">Setup</th><th className="num">Total</th></tr></thead>
                <tbody>{q.lines.map((l, i) => <tr key={i}><td data-l="Item">{l.description}</td><td data-l="Method">{METHOD[l.print_method] ?? l.print_method}</td><td data-l="Pieces" className="num">{l.quantity}</td><td data-l="Each" className="num">{cad(l.unit_cents)}</td><td data-l="Setup" className="num">{cad(l.setup_cents)}</td><td data-l="Total" className="num">{cad(l.line_total_cents)}</td></tr>)}</tbody></table></div>
              <p className="small mt-3">Money came in for this quote. {q.order_id && <Link href={`/staff/orders/${q.order_id}#price`} className="underline">Change the price on its order</Link>}.</p>
              {q.note && <p className="small mt-3"><strong>Note to the customer:</strong> {q.note}</p>}
            </Card>
          )}
        </div>
        <aside>
          <Card title="State">
            <Kv rows={[["Subtotal", cad(q.subtotal_cents)], ["Discount", q.discount_cents ? `-${cad(q.discount_cents)}` : null], ["Before shipping and tax", cad(q.subtotal_cents - q.discount_cents)],
              ["Version", q.version > 1 ? String(q.version) : null], ["Made by", q.created_by_name], ["Made", when(q.created_at)], ["Sent", q.sent_at ? when(q.sent_at) : null], ["Opened by the customer", q.viewed_at ? when(q.viewed_at) : q.status === "sent" ? "Not yet" : null],
              ["Open until", q.expires_at ? when(q.expires_at) : null], ["Reminder sent", q.reminded_at ? when(q.reminded_at) : null], ["Closed", q.decided_at ? when(q.decided_at) : null], ["Reason", q.decline_reason],
              ["Order", q.order_id ? <Link key="o" href={`/staff/orders/${q.order_id}`} className="underline">{q.order_number}{q.order_status === "cancelled" ? " (cancelled)" : q.order_paid ? " (paid)" : " (waiting for payment)"}</Link> : null]]} />
          </Card>
          {q.status === "sent" && <Card title="The customer's link"><p className="small" style={{ overflowWrap: "anywhere" }}>/q/{q.token}</p><p className="small muted">The same link is in the email. Share it only with the customer.</p></Card>}
          {open && (
            <Card title="Withdraw">
              <Act action="quote_withdraw" ask="Withdraw this quote? The customer can no longer approve it." label="Withdraw the quote" tone="plain" fields={{ id: q.id }} done="Withdrawn.">
                <label className="font-body text-sm basis-full">Reason (kept on the lead)<br /><input name="reason" className="h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full" maxLength={300} /></label>
              </Act>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
