import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AskAgain, QuoteAnswer } from "@/features/quotes/QuoteAnswer";
import { cad } from "@/features/orders/OrderSummary";
import { quoteByToken, quoteClosed } from "@/server/quotes";
import { siteData } from "@/server/settings";
import { longDay } from "@/lib/clock";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { QuoteSizes } from "@/features/quotes/QuoteSizes";
import { ShareLink } from "@/features/ui/CopyLine";
import { privateMeta } from "@/lib/pages";
import { sizeText } from "@/lib/sizes";
import { checkoutProvider } from "@/server/checkout";
import { call } from "@/server/db";
import type { QuoteList } from "@/server/sizes";
import { forStore } from "@/server/store-meta";
import { currentTenant } from "@/server/tenant";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your quote")); }
export const dynamic = "force-dynamic";
const METHOD: Record<string, string> = { screen_print: "Screen printing", embroidery: "Embroidery", dtf: "DTF transfer", dtg: "DTG print" };
const day = (iso: string | null) => (iso ? longDay(iso) : "");

// The customer's page of a staff quote, opened by the link in the email. Only the person with the link sees it.
export default async function QuotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const q = await quoteByToken(token);
  if (!q) notFound();
  const [{ tax }, tenant] = await Promise.all([siteData(), currentTenant()]);
  const origin = tenant?.origin ?? "";
  const closed = quoteClosed(q, day);
  const lists = q.status === "sent" || q.status === "approved" ? await call<QuoteList[]>("size_lists_of_quote", token) : [];
  const eTransfer = checkoutProvider() === "off";
  return (
    <StorefrontLayout>
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <p className="label-red mb-1">Quote {q.number}</p>
      <h1 className="font-display text-5xl tracking-widest mb-2">Your quote</h1>
      <p className="font-body mb-6">Prepared for {q.customer_name}.{q.status === "sent" ? ` Open until ${day(q.expires_at)}.` : ""}</p>
      <ol aria-label={`The lines of quote ${q.number}`} className="font-body border border-brand-grey-dark divide-y divide-brand-grey-dark">
        {q.lines.map((l, i) => {
          const list = lists.find((x) => x.line_no === i);
          return (
            <li key={i} className="p-4">
              <div className="flex justify-between gap-4"><p className="min-w-0 font-semibold break-words">{l.description}</p><p className="font-semibold whitespace-nowrap">{cad(l.line_total_cents)}</p></div>
              <p className="text-sm text-brand-black/70">{METHOD[l.print_method] ?? l.print_method}. {l.quantity} x {cad(l.unit_cents)}{l.setup_cents ? `, plus ${cad(l.setup_cents)} setup` : ""}</p>
              {list?.used_sizes && <p className="text-sm mt-1">Sizes: {sizeText(list.used_sizes)}</p>}
              {(q.status === "sent" || q.status === "approved") && <QuoteSizes token={q.token} line={i} what={l.description} list={list ? { manage: list.manage_token, pieces: list.pieces, target: list.target } : null} />}
            </li>
          );
        })}
      </ol>
      <dl className="font-body text-sm max-w-sm ml-auto my-6 flex flex-col gap-1">
        {q.discount_cents > 0 && <><div className="flex justify-between"><dt>Items</dt><dd>{cad(q.subtotal_cents)}</dd></div><div className="flex justify-between"><dt>Discount</dt><dd>-{cad(q.discount_cents)}</dd></div></>}
        <div className="flex justify-between font-semibold text-base"><dt>Before shipping and tax</dt><dd>{cad(q.subtotal_cents - q.discount_cents)}</dd></div>
      </dl>
      {q.note && <p className="font-body whitespace-pre-line break-words bg-brand-grey border-l-4 border-brand-red px-4 py-3 mb-6">{q.note}</p>}
      {q.status === "sent" && <details className="mb-8 font-body border border-brand-grey-dark px-4"><summary className="cursor-pointer py-3 font-semibold">Someone else approves this?</summary><div className="pb-4"><p className="text-sm mb-3">Send them this link. Whoever has it can read the quote, approve it and pay.</p><ShareLink url={`${origin}/q/${q.token}`} title={`Quote ${q.number} to approve`} label="Link to this quote" /></div></details>}
      {q.status === "sent" && <QuoteAnswer eTransfer={eTransfer} token={q.token} version={q.version} name={q.customer_name} provinces={tax.filter((t) => t.ships).map((t) => ({ code: t.province, name: t.name }))} />}
      {!closed && q.status === "approved" && q.order_paid && q.order_token && (
        <p className="font-body" role="status">You approved and paid this quote. <Link href={`/order/${q.order_token}`} className="underline text-brand-red">{q.order_due_cents ? `The price changed since. See your order and pay the ${cad(q.order_due_cents)} that is left` : "Follow your order"}</Link>.</p>
      )}
      {!closed && q.status === "approved" && !q.order_paid && <QuoteAnswer eTransfer={eTransfer} token={q.token} version={q.version} name={q.customer_name} provinces={[]} payOnly />}
      {closed && <div className="flex flex-col gap-4">
        <p className="font-body" role="status">{closed}</p>
        <AskAgain token={q.token} asked={q.asked_again} />
        <p className="font-body text-sm">Something else in mind? <Link href="/quote" className="underline text-brand-red">Ask for a new quote</Link>.</p>
      </div>}
    </div>
    </StorefrontLayout>
  );
}
