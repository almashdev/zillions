import { PRODUCT_TYPES } from "@/lib/site-seo";
import { METHODS } from "@/lib/seo/methods";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const SERVICE = new Set(["screen-printing", "embroidery", "dtf", "dtg"]);
/** Everything Zillions sells, as links: the end of every page a search can land on (REQ-012). */
export const OFFER_GROUPS: Array<{ title: string; links: Array<{ href: string; label: string }> }> = [
  { title: "Products", links: [...PRODUCT_TYPES.map((p) => ({ href: `/custom/${p.slug}`, label: cap(p.plural) })), { href: "/quote?product=promo", label: "Promo products by quote" }] },
  { title: "Methods", links: METHODS.map((m) => ({ href: SERVICE.has(m.slug) ? `/services/${m.slug}` : `/decoration/${m.slug}`, label: cap(m.short) })) },
  { title: "Ways to order", links: [{ href: "/bundles", label: "Bundles at one price" }, { href: "/rush-orders", label: "Rush orders" }, { href: "/tools/price-calculator", label: "Price calculator" }, { href: "/quote", label: "Get a quote" }] }
];

export function OfferBand() {
  return (
    <section aria-label="Everything we make" className="mt-14 border-t-4 border-brand-red bg-brand-grey p-5 sm:p-8">
      <h2 className="text-3xl mb-5">Everything we make</h2>
      <div className="grid gap-6 lg:grid-cols-3">
        {OFFER_GROUPS.map((g) => (
          <div key={g.title} className="min-w-0"><h3 className="font-subheading text-lg font-semibold mb-1">{g.title}</h3>
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-x-4 font-body">{g.links.map((l) => <li key={l.href} className="min-w-0"><a href={l.href} className="flex min-h-11 items-center underline underline-offset-2 hover:text-brand-red">{l.label}</a></li>)}</ul></div>
        ))}
      </div>
    </section>
  );
}
