import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PlainLayout } from "@/features/layout/PlainLayout";
import { InvoicePaper } from "@/features/money/InvoicePaper";
import { cad } from "@/features/orders/OrderSummary";
import { CopyLine } from "@/features/ui/CopyLine";
import { PrintButton } from "@/features/ui/PrintButton";
import { privateMeta } from "@/lib/pages";
import { longDay } from "@/lib/clock";
import { invoiceByToken } from "@/server/invoices";

export const metadata: Metadata = privateMeta("Your invoice");
export const dynamic = "force-dynamic";

// An invoice without an order, opened by the link in its email. The address holds a long random key, never an id; a draft has no page.
// Cards are not taken here: this invoice is paid by e-Transfer, and Finance records it when it arrives.
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const i = await invoiceByToken((await params).token);
  if (!i) notFound();
  return (
    <PlainLayout><div className="max-w-3xl mx-auto px-4 py-10 print:py-0">
      <p className="label-red mb-1 print:hidden">{i.seller}</p>
      <h1 className="font-display text-5xl tracking-widest mb-4">Invoice {i.number}</h1>
      <div className="flex flex-wrap gap-3 mb-6 print:hidden"><a data-bm="sm" href={`/invoice/${i.token}/pdf`} download className="h-11 px-4 inline-flex items-center border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Download the PDF</a><PrintButton /></div>
      {i.balance_cents > 0 && <section className="mb-8 border-2 border-brand-black p-4 sm:p-6 font-body print:hidden" aria-labelledby="pay-h" data-testid="invoice-pay" translate="no">
        <h2 id="pay-h" className="font-display text-3xl tracking-widest mb-2">Pay {cad(i.balance_cents)}</h2>
        {i.etransfer_email ? <><p className="mb-2">Open your bank app, choose Interac e-Transfer and copy these details in. Please send it by {longDay(i.due_on)}.</p>
          <dl className="divide-y divide-brand-grey-dark border-y border-brand-grey-dark mb-4">
            <CopyLine label="Amount (CAD)" value={cad(i.balance_cents)} copy={(i.balance_cents / 100).toFixed(2)} />
            <CopyLine label="Send to" value={i.etransfer_email} />
            <CopyLine label="Message" value={i.number ?? ""} />
            {i.answer && <CopyLine label="Security question" value="Zillions invoice code" />}
            {i.answer && <CopyLine label="Security answer" value={i.answer} />}
          </dl>
          <p>Write {i.number} in the message so we can match it to you. {i.answer ? "Keep the answer out of the message. " : ""}You get a receipt by email when it arrives. You can also pay a part now.</p></>
          : <p>Write to {i.contact ? <a href={`mailto:${i.contact}?subject=${encodeURIComponent(`Pay invoice ${i.number}`)}`} className="underline break-all hover:text-brand-red">{i.contact}</a> : "us"} and we send you a way to pay.</p>}
      </section>}
      <InvoicePaper i={i} />
      {i.contact && <p className="mt-6 font-body text-sm print:hidden">Something not right? Write to <a href={`mailto:${i.contact}?subject=${encodeURIComponent(`Invoice ${i.number}`)}`} className="underline break-all hover:text-brand-red">{i.contact}</a>.</p>}
    </div></PlainLayout>
  );
}
