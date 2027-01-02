import { longDay } from "@/lib/clock";
import { lineWords, signedCad, standWords, totalRows, type WrittenInvoice } from "./written-invoice";

/** The invoice as paper: the same on the customer's page, on the staff page before it is sent, and in print. */
export function InvoicePaper({ i }: { i: WrittenInvoice }) {
  return (
    <article className="bg-white border border-brand-grey-dark p-4 sm:p-8 font-body print:border-0 print:p-0" data-testid="invoice-paper" aria-label={i.number ? `Invoice ${i.number}` : "Draft invoice"}>
      <div className="flex flex-wrap justify-between gap-6 mb-6">
        <div className="min-w-0 break-words"><p className="font-semibold">{i.seller}</p>{i.seller_address && <p>{i.seller_address}</p>}{i.tax_number && <p className="text-sm">GST/HST number {i.tax_number}</p>}{i.contact && <p className="text-sm break-all">{i.contact}</p>}</div>
        <dl className="text-sm grid grid-cols-[auto_auto] gap-x-4 gap-y-1 content-start">{[["Invoice", i.number ?? "Draft"], ...(i.date ? [["Date", longDay(i.date)]] : []), ["Pay by", longDay(i.due_on)], ...(i.po ? [["Your reference", i.po]] : [])].map(([k, v]) => <div key={k} className="contents"><dt className="text-brand-black/70">{k}</dt><dd className="font-semibold break-words">{v}</dd></div>)}</dl>
      </div>
      <p className="text-sm text-brand-black/70">Billed to</p>
      <p className="mb-6 whitespace-pre-line break-words">{[i.name, i.company, i.email, i.address].filter(Boolean).join("\n")}</p>
      {i.lines.length === 0 ? <p className="border-y border-brand-grey-dark py-4">No line yet.</p> : (
        <ul aria-label="Lines" className="border-y border-brand-grey-dark divide-y divide-brand-grey-dark">{i.lines.map((l, n) => (
          <li key={n} className="py-3 flex justify-between gap-4"><span className="min-w-0 break-words">{l.what}<span className="block text-sm text-brand-black/70">{lineWords(l)}</span></span><span className="whitespace-nowrap font-semibold">{signedCad(l.cents)}</span></li>))}</ul>)}
      <dl className="max-w-sm ml-auto mt-4 flex flex-col gap-1">{totalRows(i).map(([k, v]) => <div key={k} className={`flex justify-between gap-4 ${k.startsWith("Total") ? "font-semibold text-lg" : ""}`}><dt>{k}</dt><dd className={k === "Tax" ? "text-right" : "whitespace-nowrap"}>{v}</dd></div>)}</dl>
      <p className="mt-6 font-semibold" data-testid="invoice-stands">{standWords(i)}</p>
      {i.payments.some((p) => p.kind !== "payment") || i.payments.length > 1 ? <ul className="mt-2 text-sm" aria-label="Payments">{i.payments.map((p, n) => <li key={n}>{longDay(p.on)}: {p.kind === "payment" ? "paid" : p.kind === "refund" ? "given back" : "credit"} {signedCad(p.amount_cents)}{p.why ? `, ${p.why}` : ""}</li>)}</ul> : null}
      {i.note && <p className="mt-6 whitespace-pre-line break-words">{i.note}</p>}
    </article>
  );
}
