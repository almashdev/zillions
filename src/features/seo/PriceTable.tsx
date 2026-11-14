import { money, type Priced } from "@/lib/seo-pages";

/** The price table of a product and decoration across the quantity bands, from the pricing engine. */
export function PriceTable({ rows, caption, current }: { rows: Priced[]; caption: string; current?: number }) {
  return (
    <div role="region" aria-label="Price table" tabIndex={0} className="overflow-x-auto border border-brand-grey-dark">
      <table className="w-full font-body text-sm">
        <caption className="text-left p-3 font-subheading font-semibold uppercase tracking-wide text-xs bg-brand-grey">{caption}</caption>
        <thead><tr className="text-left border-t border-brand-grey-dark">
          <th scope="col" className="p-3">Pieces</th><th scope="col" className="p-3 text-right">Per piece</th><th scope="col" className="p-3 text-right">Setup</th><th scope="col" className="p-3 text-right">Order total</th><th scope="col" className="p-3 text-right">All in, per piece</th>
        </tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.quantity} className={`border-t border-brand-grey-dark ${r.quantity === current ? "bg-brand-grey font-semibold" : ""}`}>
              <th scope="row" className="p-3 text-left font-normal">{r.quantity.toLocaleString("en-CA")}</th>
              <td className="p-3 text-right">{money(r.unit)}</td><td className="p-3 text-right">{r.setup > 0 ? money(r.setup) : "None"}</td>
              <td className="p-3 text-right">{money(r.total)}</td><td className="p-3 text-right">{money(r.perPieceAllIn)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Faq({ items }: { items: Array<{ question: string; answer: string }> }) {
  return (
    <section className="mt-10">
      <h2 className="text-3xl mb-4">Questions</h2>
      <dl className="flex flex-col gap-4">
        {items.map((f) => (<div key={f.question}><dt className="font-subheading font-semibold text-lg">{f.question}</dt><dd className="font-body text-brand-black/80 mt-1">{f.answer}</dd></div>))}
      </dl>
    </section>
  );
}

export function LinkList({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  if (links.length === 0) return null;
  return (
    <section className="mt-10">
      <h2 className="text-3xl mb-4">{title}</h2>
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 font-body">
        {links.map((l) => <li key={l.href}><a href={l.href} className="underline underline-offset-2 hover:text-brand-red">{l.label}</a></li>)}
      </ul>
    </section>
  );
}
