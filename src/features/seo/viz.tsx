import "@almash/kit/seo-viz/viz.css";
import "@almash/kit/seo-viz/viz-standalone.css";
import "./viz-theme.css";
import type { VizLink, VizSection } from "@almash/kit/seo-viz";
import { money, type Priced } from "@/lib/seo-pages";
import type { Grid, Section } from "@/lib/seo/families";

// REQ-081: the SEO pages' data as board sections for @almash/kit/seo-viz. Every figure comes from the same rows and text the page prints.
const pieces = (n: number) => `${n.toLocaleString("en-CA")} pieces`;

/** A price table across the quantity bands: the all-in price at the smallest and largest band, the setup, a column chart and the full table. */
export function priceSection(id: string, heading: string, rows: Priced[], caption: string, opts: { current?: number; paras?: string[]; links?: VizLink[] } = {}): VizSection {
  const first = rows[0]!; const last = rows[rows.length - 1]!; const cur = rows.find((r) => r.quantity === opts.current);
  return {
    id, heading, icon: "dollar", paras: [...(opts.paras ?? []), caption],
    stats: [
      ...(cur ? [{ value: money(cur.total), label: `Order total at ${pieces(cur.quantity)}`, key: true }] : []),
      { value: money(first.perPieceAllIn), unit: "a piece", label: `All in at ${pieces(first.quantity)}`, key: true },
      { value: money(last.perPieceAllIn), unit: "a piece", label: `All in at ${pieces(last.quantity)}`, key: true },
      { value: first.setup > 0 ? money(first.setup) : "None", label: "Setup", icon: "wrench" }
    ],
    chart: { caption: "All-in price per piece by quantity (CAD, before tax)", bars: rows.map((r) => ({ label: pieces(r.quantity), value: r.perPieceAllIn, text: money(r.perPieceAllIn) })) },
    table: { head: ["Pieces", "Per piece", "Setup", "Order total", "All in, per piece"], rows: rows.map((r) => [r.quantity.toLocaleString("en-CA"), money(r.unit), r.setup > 0 ? money(r.setup) : "None", money(r.total), money(r.perPieceAllIn)]) },
    links: opts.links
  };
}

export const gridSection = (id: string, g: Grid): VizSection => ({ id, heading: g.caption, icon: "chart", paras: [], table: { head: g.head, rows: g.rows } });

const ICON: Array<[RegExp, string]> = [[/cost|price|pay|save/i, "dollar"], [/ship|deliver|arriv|time|turnaround/i, "truck"], [/colou?r|fabric|garment|feel/i, "palette"], [/size|position|where|place/i, "pin"], [/care|wash|durab|last/i, "shield"], [/design|art|logo/i, "sparkle"]];
export const textSection = (id: string, s: Section): VizSection => ({ id, heading: s.h, icon: ICON.find(([re]) => re.test(s.h))?.[1] ?? "check", paras: [...(s.p ?? []), ...(s.ul ?? [])] });

export const linkSection = (id: string, heading: string, links: VizLink[]): VizSection => ({ id, heading, icon: "route", paras: [], links });
