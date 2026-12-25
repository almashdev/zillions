import { MethodPicker } from "@/features/tools/MethodPicker";
import { ToolPage } from "@/features/tools/ToolPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { ARTS, GARMENTS, pickMethod } from "@/lib/method-picker";
import { METHOD_LABEL, METHOD_SLUG } from "@/lib/site-seo";
import { money } from "@/lib/seo-pages";

export const metadata = staticMeta("/tools/method-picker");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export default async function Picker() {
  await siteData();
  return (
    <ToolPage path="/tools/method-picker" h1="Which decoration method should I pick?" lead="Answer three questions and get one method, the reason and the price.">
      <MethodPicker />
      <h2 className="text-3xl mt-12 mb-2">Every answer at 50 pieces</h2>
      <p className="font-body text-brand-black/80 mb-4">The method we would pick for each garment and design, with the price of one piece, setup included.</p>
      <div role="region" aria-label="Method by garment and design" tabIndex={0} className="overflow-x-auto"><table className="stack-table w-full md:min-w-[46rem] border-collapse font-body text-sm">
        <thead><tr className="bg-brand-black text-white text-left"><th scope="col" className="p-3">Garment</th>{ARTS.map((a) => <th key={a.key} scope="col" className="p-3">{a.label}</th>)}</tr></thead>
        <tbody>{GARMENTS.map((g) => <tr key={g.key} className="border-b border-brand-grey-dark align-top"><th scope="row" className="p-3 text-left">{g.label}</th>{ARTS.map((a) => { const r = pickMethod(g.key, a.key, 50); return <td key={a.key} data-l={a.label} className="p-3"><span><a href={`/services/${METHOD_SLUG[r.method]}`} className="underline underline-offset-2 inline-block py-1">{cap(METHOD_LABEL[r.method]!)}</a><br />{money(r.price.each)}</span></td>; })}</tr>)}</tbody>
      </table></div>
    </ToolPage>
  );
}
