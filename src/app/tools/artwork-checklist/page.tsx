import { ArtworkCheck } from "@/features/tools/ArtworkCheck";
import { ToolPage } from "@/features/tools/ToolPage";
import { ART_CHECKLIST } from "@/lib/artwork-check";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/tools/artwork-checklist");
const WIDTHS: Array<[string, number]> = [["Left chest", 4], ["Center chest", 10], ["Full front or back", 13]];
export default function Checklist() {
  return (
    <ToolPage path="/tools/artwork-checklist" h1="Artwork file checklist" lead="Check that your file prints sharp at the size you want, then go through the list before you send it.">
      <ArtworkCheck />
      <h2 className="text-3xl mt-10 mb-4">Before you send it</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{ART_CHECKLIST.map((s) => <section key={s.title} className="border border-brand-grey-dark p-5"><h3 className="font-subheading text-xl font-semibold mb-2">{s.title}</h3><ul className="font-body flex flex-col gap-2">{s.items.map((i) => <li key={i} className="flex gap-3"><span aria-hidden="true" className="mt-1 w-4 h-4 shrink-0 border-2 border-brand-red" /><span>{i}</span></li>)}</ul></section>)}</div>
      <h2 className="text-3xl mt-10 mb-4">How many pixels you need</h2>
      <div className="overflow-x-auto"><table className="w-full border-collapse font-body text-sm"><thead><tr className="bg-brand-black text-white text-left"><th scope="col" className="p-3">Print</th><th scope="col" className="p-3">Width</th><th scope="col" className="p-3">Sharp</th><th scope="col" className="p-3">Least for a photo</th></tr></thead>
        <tbody>{WIDTHS.map(([n, w]) => <tr key={n} className="border-b border-brand-grey-dark"><th scope="row" className="p-3 text-left">{n}</th><td className="p-3">{w} in</td><td className="p-3">{(w * 300).toLocaleString("en-CA")} px</td><td className="p-3">{(w * 150).toLocaleString("en-CA")} px</td></tr>)}</tbody></table></div>
      <p className="mt-6"><a data-bm="primary" href="/quote" className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Send your artwork with a quote</a></p>
    </ToolPage>
  );
}
