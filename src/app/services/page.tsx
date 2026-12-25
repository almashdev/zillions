import type { PrintMethod } from "@/types/database";
import { HubPage } from "@/features/seo/HubPage";
import { MethodChart } from "@/features/tools/MethodChart";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHOD_SLUG } from "@/lib/site-seo";
import { ASSUMPTION, METHOD_LABEL, METHOD_NOTES, money, priceAt } from "@/lib/seo-pages";
import { FIT_WORDS, methodBySlug } from "@/lib/seo/methods";

export const metadata = staticMeta("/services");
const METHODS: Array<[PrintMethod, string]> = [["screen_print", "screen-printing"], ["embroidery", "embroidery"], ["dtf", "dtf"], ["dtg", "dtg"]];
export default async function Services() {
  await siteData();
  const g = (s: string) => methodBySlug(s)!; const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const rows: Array<[string, (m: PrintMethod, s: string) => string]> = [
    ["50 T-shirts, each", (m) => money(priceAt("t-shirt", m, 50).perPieceAllIn)], ["That price is for", (m) => cap(ASSUMPTION[m])], ["Setup", (m) => { const x = priceAt("t-shirt", m, 50).setup; return x ? money(x) : "None"; }],
    ["Pick it for", (_, s) => g(s).best[0]!], ["Avoid it for", (_, s) => g(s).avoid[0]!], ["Cotton", (_, s) => cap(FIT_WORDS[g(s).fit.cotton])], ["Polyester", (_, s) => cap(FIT_WORDS[g(s).fit.poly])], ["Feel", (_, s) => g(s).feel], ["Life in the wash", (_, s) => g(s).durability]
  ];
  return <HubPage path="/services" h1="Decoration methods compared" trail={[["Home", "/"], ["Decoration methods"]]}
    intro="Four ways to put your design on a garment. Your artwork, the fabric and the number of pieces decide which one fits."
    groups={[{ title: "Read more about each", cards: METHODS.map(([m]) => ({ href: `/services/${METHOD_SLUG[m]}`, title: cap(METHOD_LABEL[m]!), figure: `${money(priceAt("t-shirt", m, 50).perPieceAllIn)} a T-shirt at 50 pieces`, text: METHOD_NOTES[m].best, art: { product: m === "embroidery" ? "hat-snapback" : "t-shirt", method: m, placement: m === "embroidery" ? "hat-front" : "center-chest" } })) }]}>
    <p className="mb-8"><a data-bm="primary" href="/tools/method-picker" className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Pick a method in three questions</a></p>
    <h2 className="text-3xl mb-4">Side by side</h2>
    <div role="region" aria-label="Methods side by side" tabIndex={0} className="overflow-x-auto mb-10"><table className="stack-table w-full md:min-w-[44rem] border-collapse font-body text-sm"><thead><tr className="bg-brand-black text-white text-left"><td className="p-3" />{METHODS.map(([m]) => <th key={m} scope="col" className="p-3">{cap(METHOD_LABEL[m]!)}</th>)}</tr></thead>
      <tbody>{rows.map(([h, f]) => <tr key={h} className="border-b border-brand-grey-dark align-top"><th scope="row" className="p-3 text-left bg-brand-grey sticky left-0">{h}</th>{METHODS.map(([m, s]) => <td key={m} data-l={cap(METHOD_LABEL[m]!)} className="p-3">{f(m, s)}</td>)}</tr>)}</tbody></table></div>
    <h2 className="text-3xl mb-4">What the quantity does to the price</h2>
    <MethodChart />
  </HubPage>;
}
