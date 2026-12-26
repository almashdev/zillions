import { longDay, longMonth } from "@/lib/clock";
import { cad } from "@/features/orders/OrderSummary";

export interface Statement {
  id: string; shop_name: string; shop_address: string; period_start: string; period_end: string; earned_cents: number; charges_cents: number; paid_cents: number; pending_cents: number; created_at: string;
  jobs: Array<{ number: string; shipped_on: string; item: string; pieces: number; reprint: boolean; earned_cents: number }>;
  charges: Array<{ on: string; reason: string; amount_cents: number }>;
  payouts: Array<{ reference: string; sent_on: string; amount_cents: number; transfer_id: string | null }>;
}
const th = "p-2 text-left";

/** A print shop's monthly statement, the same for the shop and for Finance, and fit to print. */
export function StatementView({ s }: { s: Statement }) {
  return (
    <article className="bg-white border border-brand-grey-dark p-6 font-body text-sm print:border-0">
      <h1 className="font-display text-4xl tracking-widest mb-1">Statement, {longMonth(s.period_start)}</h1>
      <p className="mb-6">{s.shop_name}{s.shop_address ? `, ${s.shop_address}` : ""}. From {longDay(s.period_start)} to {longDay(s.period_end)}.</p>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[["Earned", s.earned_cents], ["Charges", s.charges_cents], ["Paid in the month", s.paid_cents], ["Still to be paid", s.pending_cents]].map(([k, v]) => (
          <div key={k as string} className="border border-brand-grey-dark p-3"><dt>{k}</dt><dd className="text-xl font-semibold">{cad(v as number)}</dd></div>))}
      </dl>
      <h2 className="font-subheading font-semibold uppercase tracking-widest text-xs mb-2">Jobs shipped</h2>
      <table className="w-full mb-6"><caption className="sr-only">Jobs shipped in the month</caption>
        <thead><tr className="bg-brand-grey"><th scope="col" className={th}>Job</th><th scope="col" className={th}>Shipped</th><th scope="col" className={th}>Item</th><th scope="col" className={th}>Pieces</th><th scope="col" className={th}>Earned</th></tr></thead>
        <tbody>{s.jobs.length === 0 ? <tr><td colSpan={5} className="p-2">None.</td></tr> : s.jobs.map((j) => <tr key={j.number} className="border-t border-brand-grey-dark"><th scope="row" className={th}>{j.number}{j.reprint ? " (reprint)" : ""}</th><td data-l="Shipped" className="p-2">{longDay(j.shipped_on)}</td><td data-l="Item" className="p-2">{j.item}</td><td data-l="Pieces" className="p-2">{j.pieces}</td><td data-l="Earned" className="p-2">{cad(j.earned_cents)}</td></tr>)}</tbody>
      </table>
      <h2 className="font-subheading font-semibold uppercase tracking-widest text-xs mb-2">Charges</h2>
      <table className="w-full mb-6"><caption className="sr-only">Charges in the month</caption>
        <thead><tr className="bg-brand-grey"><th scope="col" className={th}>Date</th><th scope="col" className={th}>For</th><th scope="col" className={th}>Amount</th></tr></thead>
        <tbody>{s.charges.length === 0 ? <tr><td colSpan={3} className="p-2">None.</td></tr> : s.charges.map((c, i) => <tr key={i} className="border-t border-brand-grey-dark"><td data-l="Date" className="p-2">{longDay(c.on)}</td><th scope="row" className={th}>{c.reason}</th><td data-l="Amount" className="p-2">{cad(c.amount_cents)}</td></tr>)}</tbody>
      </table>
      <h2 className="font-subheading font-semibold uppercase tracking-widest text-xs mb-2">Payments sent</h2>
      <table className="w-full mb-4"><caption className="sr-only">Payments sent in the month</caption>
        <thead><tr className="bg-brand-grey"><th scope="col" className={th}>For</th><th scope="col" className={th}>Sent</th><th scope="col" className={th}>Amount</th><th scope="col" className={th}>Transfer</th></tr></thead>
        <tbody>{s.payouts.length === 0 ? <tr><td colSpan={4} className="p-2">None.</td></tr> : s.payouts.map((p) => <tr key={p.reference} className="border-t border-brand-grey-dark"><th scope="row" className={th}>{p.reference}</th><td data-l="Sent" className="p-2">{longDay(p.sent_on)}</td><td data-l="Amount" className="p-2">{cad(p.amount_cents)}</td><td data-l="Transfer" className="p-2 break-all">{p.transfer_id ?? ""}</td></tr>)}</tbody>
      </table>
      <p>Charges come off your next payments. Earned less charges equals what was paid plus what is still to be paid. Questions: reply to the statement email.</p>
    </article>
  );
}
