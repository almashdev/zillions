import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuoteAnswer } from "@/features/quotes/QuoteAnswer";
import { cad } from "@/features/orders/OrderSummary";
import { quoteByToken } from "@/server/quotes";
import { siteData } from "@/server/settings";

export const metadata: Metadata = { title: "Your quote", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
const METHOD: Record<string, string> = { screen_print: "Screen printing", embroidery: "Embroidery", dtf: "DTF transfer", dtg: "DTG print" };
const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "America/Toronto" }).format(new Date(iso)) : "");

// The customer's page of a staff quote, opened by the link in the email. Only the person with the link sees it.
export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await quoteByToken(token);
  if (!q) notFound();
  const { tax } = await siteData();
  const closed: Record<string, string> = {
    expired: `This quote expired on ${day(q.expires_at)}. Prices may have changed since. Ask us for a new one and we will send it the same day.`,
    declined: "You declined this quote. If you change your mind, ask us for a new one.",
    withdrawn: "We withdrew this quote. Ask us for a new one, or reply to our email."
  };
  return (
    <main className="max-w-3xl mx-auto px-4 py-10">
      <p className="label-red mb-1">Quote {q.number}</p>
      <h1 className="font-display text-5xl tracking-widest mb-2">Your quote</h1>
      <p className="font-body mb-6">Prepared for {q.customer_name}.{q.status === "sent" ? ` Open until ${day(q.expires_at)}.` : ""}</p>
      <div className="overflow-x-auto border border-brand-grey-dark mb-6">
        <table className="w-full font-body text-sm">
          <caption className="sr-only">The lines of quote {q.number}</caption>
          <thead><tr className="bg-brand-black text-white text-left"><th scope="col" className="p-3">Item</th><th scope="col" className="p-3 text-right">Pieces</th><th scope="col" className="p-3 text-right">Each</th><th scope="col" className="p-3 text-right">Setup</th><th scope="col" className="p-3 text-right">Total</th></tr></thead>
          <tbody>
            {q.lines.map((l, i) => (
              <tr key={i} className="border-t border-brand-grey-dark"><th scope="row" className="p-3 text-left font-normal">{l.description}<span className="block text-brand-black/70">{METHOD[l.print_method] ?? l.print_method}</span></th>
                <td className="p-3 text-right">{l.quantity}</td><td className="p-3 text-right">{cad(l.unit_cents)}</td><td className="p-3 text-right">{l.setup_cents ? cad(l.setup_cents) : "None"}</td><td className="p-3 text-right">{cad(l.line_total_cents)}</td></tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-brand-black"><th scope="row" colSpan={4} className="p-3 text-right">Subtotal</th><td className="p-3 text-right">{cad(q.subtotal_cents)}</td></tr>
            {q.discount_cents > 0 && <tr><th scope="row" colSpan={4} className="p-3 text-right">Discount</th><td className="p-3 text-right">-{cad(q.discount_cents)}</td></tr>}
          </tfoot>
        </table>
      </div>
      {q.note && <p className="font-body whitespace-pre-line bg-brand-grey border-l-4 border-brand-red px-4 py-3 mb-6">{q.note}</p>}
      {q.status === "sent" && <QuoteAnswer token={q.token} name={q.customer_name} provinces={tax.filter((t) => t.ships).map((t) => ({ code: t.province, name: t.name }))} />}
      {q.status === "approved" && q.order_paid && q.order_token && (
        <p className="font-body" role="status">You approved and paid this quote. <Link href={`/order/${q.order_token}`} className="underline text-brand-red">Follow your order</Link>.</p>
      )}
      {q.status === "approved" && !q.order_paid && <QuoteAnswer token={q.token} name={q.customer_name} provinces={[]} payOnly />}
      {closed[q.status] && <p className="font-body" role="status">{closed[q.status]} <Link href="/quote" className="underline text-brand-red">Ask for a quote</Link>.</p>}
    </main>
  );
}
