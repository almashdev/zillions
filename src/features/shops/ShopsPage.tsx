import Link from "next/link";
import Image from "next/image";
import { notFound, permanentRedirect } from "next/navigation";
import "@almash/kit/seo-viz/viz.css";
import "@almash/kit/seo-viz/viz-standalone.css";
import "@/features/seo/viz-theme.css";
import { VizBoard } from "@almash/kit/seo-viz";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { dynamicMeta } from "@/lib/pages";
import { ANGLES, SHOP_METHODS, basePaths, indexable, parse, pathOf, shopPage } from "@/lib/seo/shops";
import { methodBySlug } from "@/lib/seo/methods";
import { placeBySlug, retiredTo } from "@/lib/seo/places";
import { shopPlaces } from "@/server/shops";
import { stays } from "@/server/earned";

const ZILLIONS_LOGO = "/zillions-logo-white.webp";
// REQ-082: the print shops' pages. Own shell: the brand mark and the legal pages, nothing that links or names the customer side.
function load(parts: string[]) {
  const a = parse(parts); if (!a) notFound();
  const place = a.place ? placeBySlug(a.place) : null; if (a.place && !place) { const to = retiredTo(a.place); if (to) permanentRedirect(pathOf({ ...a, place: to })); notFound(); }
  const page = shopPage(a, place); if (!page) notFound();
  const hasLocal = !!place && shopPlaces().some((p) => p.slug === place.slug);
  return { a, page, index: indexable(a, place, hasLocal) };
}
export const shopsMetadata = async (parts: string[]) => {
  if (!parse(parts)) return { title: "Page not found", robots: { index: false, follow: false } };
  const { page, index } = load(parts); return dynamicMeta({ path: page.path, title: page.title, description: page.description, index: await stays(page.path, index) });
};
function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="bg-brand-black"><div className="max-w-5xl mx-auto px-4 sm:px-6 py-4"><Link href="/shops" aria-label="Print shops"><Image src={ZILLIONS_LOGO} alt="Zillions" width={160} height={40} className="h-9 w-auto object-contain" /></Link></div></header>
      <main>{children}</main>
      <footer className="border-t border-brand-grey-dark mt-16"><ul className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-wrap gap-x-6 gap-y-2 font-body text-sm"><li><Link href="/for-print-shops" className="inline-flex min-h-11 items-center hover:text-brand-red">Apply as a print shop</Link></li><li><Link href="/privacy" className="inline-flex min-h-11 items-center hover:text-brand-red">Privacy policy</Link></li><li><Link href="/terms" className="inline-flex min-h-11 items-center hover:text-brand-red">Terms of use</Link></li></ul></footer>
    </>
  );
}
const chip = "inline-flex items-center px-4 min-h-11 border border-brand-grey-dark font-body text-sm hover:border-brand-red";

export function ShopsPage({ parts }: { parts: string[] }) {
  const { page: d } = load(parts);
  const trail = d.trail.map(([n, p]) => (p ? ([n, p] as const) : ([n] as const)));
  return (
    <Shell>
      <JsonLd path={d.path} trail={trail} />
      <article className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">{d.h1}</h1>
        <p className="font-body text-lg mb-6">{d.lead}</p>
        <p className="mb-8"><a data-bm="primary" href="/for-print-shops" className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Apply as a print shop</a></p>
        <VizBoard sections={d.sections} />
        <p className="font-body text-xs mt-3">Sources: {d.sources.map((x) => x.name).join("; ")}.</p>
        <nav aria-label="More" className="mt-10"><h2 className="text-2xl mb-3">More pages for shops</h2><ul className="flex flex-wrap gap-3">{d.links.map((l) => <li key={l.href}><Link className={chip} href={l.href}>{l.label}</Link></li>)}</ul></nav>
      </article>
    </Shell>
  );
}
export function ShopsHub() {
  const trail = [["Home", "/"], ["Print shops"]] as const;
  return (
    <Shell>
      <JsonLd path="/shops" trail={trail} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10"><Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Work for print shops</h1>
        <p className="font-body text-lg max-w-3xl mb-8">Paid jobs, blanks delivered, proofs approved before you print, and payouts for every shipped job.</p>
        {SHOP_METHODS.map((m) => <section key={m}><h2 className="text-2xl mt-8 mb-3">{methodBySlug(m)!.name}</h2><ul className="flex flex-wrap gap-3">{ANGLES.map((an) => <li key={an.slug}><Link className={chip} href={`/shops/${m}/${an.slug}`}>{an.name}</Link></li>)}</ul></section>)}
      </div>
    </Shell>
  );
}
export const shopsHubMetadata = () => dynamicMeta({ path: "/shops", title: "Work for print shops: paid jobs and payouts", description: "Print shops get paid jobs, blanks delivered, proofs approved before printing and a payout for every shipped job. See how it works by method.", index: true });
export { basePaths };
