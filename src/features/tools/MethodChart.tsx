import { compareMethods, defaultSpec, FULL_COLOUR, quoteFor } from "@/lib/price-options";
import { METHOD_LABEL, PRODUCT_TYPES, QTY_BANDS } from "@/lib/site-seo";
import type { PrintMethod } from "@/types/database";

const fmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// checked for colour-blind readers on white; every line also carries its name
const COLOUR: Record<PrintMethod, string> = { screen_print: "#cc0000", embroidery: "#2a78d6", dtf: "#b87400", dtg: "#1baf7a" };
const W = 640, H = 320, L = 44, R = 128, T = 14, B = 34;

/** The all-in price of a piece by quantity, one line per method, with the same figures in a table under it. */
export function MethodChart({ type = "t-shirt", colours = 1 }: { type?: string; colours?: number }) {
  const p = PRODUCT_TYPES.find((x) => x.type === type)!; const spec = { ...defaultSpec(type, "screen_print"), colours };
  const methods = compareMethods(spec).map((q) => q.method);
  const series = methods.map((m) => ({ m, pts: QTY_BANDS.map((q) => quoteFor({ ...spec, quantity: q }, m)!) }));
  const max = Math.ceil(Math.max(...series.flatMap((s) => s.pts.map((x) => x.each))) / 20) * 20; // four equal steps of whole dollars
  const x = (i: number) => L + (i * (W - L - R)) / (QTY_BANDS.length - 1); const y = (v: number) => T + (1 - v / max) * (H - T - B);
  // names at the line ends, pushed apart when two lines finish close together
  const ends = series.map((s) => ({ m: s.m, y: y(s.pts[s.pts.length - 1]!.each) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i]!.y - ends[i - 1]!.y < 17) ends[i]!.y = ends[i - 1]!.y + 17;
  const over = ends[ends.length - 1]!.y - (H - B + 4); if (over > 0) for (const e of ends) e.y -= over;
  const design = colours >= FULL_COLOUR ? "a full-colour design" : `a ${colours === 1 ? "one" : colours} colour design`;
  return (
    <figure className="border border-brand-grey-dark p-4 sm:p-6">
      <figcaption className="font-body text-sm text-brand-black/80 mb-3">All-in price of one {p.singular} by quantity, for {design} up to 10 by 10 inches in one place (CAD, before tax).</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto hidden sm:block" aria-hidden="true" focusable="false">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} stroke="#e0e0e0" /><text x={L - 8} y={y(max * f) + 4} textAnchor="end" fontSize="12" fill="#6b6b6b">${Math.round(max * f)}</text></g>)}
        {QTY_BANDS.map((q, i) => <text key={q} x={x(i)} y={H - 10} textAnchor="middle" fontSize="12" fill="#6b6b6b">{q.toLocaleString("en-CA")}</text>)}
        {series.map((s) => <g key={s.m}>
          <polyline fill="none" stroke={COLOUR[s.m]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" points={s.pts.map((v, i) => `${x(i)},${y(v.each)}`).join(" ")} />
          {s.pts.map((v, i) => <circle key={i} cx={x(i)} cy={y(v.each)} r="4.5" fill={COLOUR[s.m]} stroke="#fff" strokeWidth="2"><title>{`${v.quantity} pieces, ${METHOD_LABEL[s.m]}: ${fmt.format(v.each)}`}</title></circle>)}
        </g>)}
        {ends.map((e) => <g key={e.m}><circle cx={W - R + 14} cy={e.y} r="4" fill={COLOUR[e.m]} /><text x={W - R + 24} y={e.y + 4} fontSize="13" fill="#0a0a0a">{cap(METHOD_LABEL[e.m]!)}</text></g>)}
      </svg>
      <div role="region" aria-label="Price of one piece by quantity and method" tabIndex={0} className="overflow-x-auto sm:mt-4">
        <table className="w-full border-collapse font-body text-sm tabular-nums">
          <thead><tr className="text-left border-b border-brand-black"><th scope="col" className="py-2 pr-2">Pieces</th>{series.map((s) => <th key={s.m} scope="col" className="py-2 px-1 text-right font-semibold"><span className="inline-block w-2 h-2 rounded-full mr-1" style={{ background: COLOUR[s.m] }} aria-hidden="true" />{cap(METHOD_LABEL[s.m]!)}</th>)}</tr></thead>
          <tbody>{QTY_BANDS.map((q, i) => { const low = Math.min(...series.map((s) => s.pts[i]!.each)); return (
            <tr key={q} className="border-b border-brand-grey-dark"><th scope="row" className="text-left py-2 pr-2 font-normal">{q.toLocaleString("en-CA")}</th>{series.map((s) => <td key={s.m} className={`py-2 px-1 text-right ${s.pts[i]!.each === low ? "font-bold" : ""}`}>{fmt.format(s.pts[i]!.each)}</td>)}</tr>); })}</tbody>
        </table>
      </div>
      <p data-app="skip" className="font-body text-xs text-brand-black/70 mt-2">Bold is the lowest price at that quantity.</p>
    </figure>
  );
}
