import { Art } from "@/features/seo/Art";
import { ToolPage } from "@/features/tools/ToolPage";
import { staticMeta } from "@/lib/pages";
import { LOCATIONS, methodBySlug } from "@/lib/seo/methods";
import { productBySlug } from "@/lib/seo-pages";

export const metadata = staticMeta("/tools/size-guide");
const GROUPS: Array<[string, string[]]> = [["Front", ["left-chest", "right-chest", "center-chest", "full-front", "pocket", "lower-hem"]], ["Back and hood", ["back", "upper-back", "hood"]], ["Sleeves and collar", ["sleeve", "full-sleeve", "neck-label"]], ["Hats", ["hat-front", "hat-side", "hat-back"]], ["Bags", ["tote-front"]]];
export default function SizeGuide() {
  const by = new Map(LOCATIONS.map((l) => [l.slug, l]));
  return (
    <ToolPage path="/tools/size-guide" h1="Print size and placement guide" lead="Where a design goes on each garment, and how large it usually is. The red area is the print, drawn about to scale.">
      <nav aria-label="Parts of the guide"><ul className="flex flex-wrap gap-2 font-body">{GROUPS.map(([g]) => <li key={g}><a href={`#${g.toLowerCase().replace(/ /g, "-")}`} className="inline-flex min-h-11 items-center px-4 border border-brand-grey-dark hover:border-brand-red">{g}</a></li>)}</ul></nav>
      {GROUPS.map(([g, slugs]) => (
        <section key={g} id={g.toLowerCase().replace(/ /g, "-")} className="mt-8 scroll-mt-28"><h2 className="text-3xl mb-3">{g}</h2>
          <ul className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-4">{slugs.map((s) => { const l = by.get(s)!; const type = productBySlug(l.products[0]!)!.type; return (
            <li key={s} className="border border-brand-grey-dark p-4 flex gap-4 min-[480px]:flex-col min-[480px]:gap-0">
              <Art product={type} placement={s} className={`shrink-0 self-start w-24 min-[480px]:self-center min-[480px]:mb-3 ${l.hat ? "min-[480px]:w-48" : "min-[480px]:w-36"}`} />
              <div className="min-w-0">
              <h3 className="font-subheading text-xl font-semibold"><a href={`/placement/${s}`} className="hover:text-brand-red underline underline-offset-4">{l.name}</a></h3>
              <p className="font-body font-semibold">{l.typical}</p><p className="font-body text-sm text-brand-black/80 mt-1">{l.where}</p><p className="font-body text-sm mt-2">{l.tip}</p></div>
            </li>); })}</ul></section>
      ))}
      <h2 className="text-3xl mt-12 mb-4">All sizes in one table</h2>
      <div role="region" aria-label="Print sizes by placement" tabIndex={0} className="overflow-x-auto"><table className="stack-table w-full md:min-w-[40rem] border-collapse font-body text-sm">
        <thead><tr className="bg-brand-black text-white text-left"><th scope="col" className="p-3">Placement</th><th scope="col" className="p-3">Usual size</th><th scope="col" className="p-3">Methods that suit it</th></tr></thead>
        <tbody>{LOCATIONS.map((l) => <tr key={l.slug} className="border-b border-brand-grey-dark"><th scope="row" className="p-3 text-left">{l.name}</th><td data-l="Usual size" className="p-3">{l.typical.replace(/^Usually /, "").replace(/\.$/, "").replace(/^./, (c) => c.toUpperCase())}</td><td data-l="Methods" className="p-3">{l.suits.map((s) => methodBySlug(s)!.short).join(", ")}</td></tr>)}</tbody>
      </table></div>
    </ToolPage>
  );
}
