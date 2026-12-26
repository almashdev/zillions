// REQ-082 / SEO data section I: the data cards of a customer page (brand, decoration, placement, use case, place). Each card
// is built from a figure we hold (the price engine, the decoration guide, the production and shipping settings, the use-case
// guide) or from a cited place dataset in the kit (@almash/kit/place-data). A card with no data is left out; nothing is guessed.
import { baseSlug } from "@almash/kit/world-places";
import { makeCtx, placeBoard, type PlaceRef, type Source } from "@almash/kit/place-data";
import type { VizSection } from "@almash/kit/seo-viz";
import { sentences } from "@/lib/pages";
import { money, shippingFacts, speedDays } from "@/lib/seo-pages";
import type { Priced } from "@/lib/seo-pages";
import type { Fit, Method } from "./methods";
import { closedNote, placeIndex, shipsTo, type Place } from "./places";
import type { UseCase } from "./usecases";

const ENGINE: Source = { name: "Zillions price list, the one the checkout charges", url: "/quote" };
const GUIDE: Source = { name: "Zillions decoration guide", url: "/decoration" };

/** I4: the price of one piece, all in, at each quantity. */
export function priceBreaks(rows: Priced[] | undefined): VizSection | null {
  if (!rows || rows.length < 2) return null;
  const lo = rows[rows.length - 1]!, hi = rows[0]!;
  return { id: "price-breaks", heading: "How the price drops with quantity", icon: "chart",
    paras: [`One piece costs ${money(hi.perPieceAllIn)} at ${hi.quantity} pieces and ${money(lo.perPieceAllIn)} at ${lo.quantity}, with setup included.`],
    chart: { caption: "Price per piece, all in, by quantity", bars: rows.map((r) => ({ label: `${r.quantity} pieces`, value: Math.round(r.perPieceAllIn * 100), text: money(r.perPieceAllIn) })), max: Math.round(hi.perPieceAllIn * 100) },
    stats: [{ value: money(lo.perPieceAllIn), label: `Per piece at ${lo.quantity}`, key: true }, { value: money(hi.perPieceAllIn), label: `Per piece at ${hi.quantity}` }] };
}

/** I3, I21: how a decoration method works and what it needs. */
export function methodFacts(m: Method | undefined): VizSection | null {
  if (!m) return null;
  return { id: "method-facts", heading: `${m.name} at a glance`, icon: "palette", paras: [m.how],
    table: { head: ["Question", "Answer"], rows: [["How it feels", m.feel], ["How long it lasts", m.durability], ["Colours", m.colours], ["Setup", m.setup], ["Minimum order", m.minimum]] } };
}

const FIT_VALUE: Record<Fit, number> = { great: 3, good: 2, limited: 1 };
const FIT_TEXT: Record<Fit, string> = { great: "Excellent", good: "Good", limited: "Limited" };
/** How well a method works on cotton, blends and polyester (our decoration guide). */
export function fabricFit(m: Method | undefined): VizSection | null {
  if (!m) return null;
  const rows = ([["Cotton", "cotton"], ["Cotton and polyester blends", "blend"], ["Polyester", "poly"]] as const).map(([label, k]) => ({ label, value: FIT_VALUE[m.fit[k]], text: FIT_TEXT[m.fit[k]] }));
  return { id: "fabric-fit", heading: `${m.name} by fabric`, icon: "bag", paras: [m.fitNote.cotton, m.fitNote.poly],
    chart: { caption: "How well it works by fabric", bars: rows, max: 3 } };
}

/** I6, I22, I23: production days at each speed and what shipping costs (the production and shipping settings). */
export function turnaround(place: Place | undefined): VizSection | null {
  const days = speedDays(); const sh = shippingFacts();
  if (!days.length) return null;
  const std = days.find((d) => d.tier === "standard") ?? days[0]!;
  const paras = [`Counted in business days from the day you order. We print only after you approve the proof, so approve it as soon as it arrives.${place && !shipsTo(place) ? ` ${closedNote(place)}` : ""}`];
  return { id: "turnaround", heading: "How long it takes", icon: "truck", paras,
    timeline: days.map((d) => ({ when: `${d.days[0]} to ${d.days[1]} days`, title: d.label, sub: d.tier === "rush" ? "Costs more" : d.tier === "economy" ? "Lowest price" : "The usual choice" })),
    stats: [{ value: `${std.days[0]} to ${std.days[1]}`, unit: "business days", label: "Standard delivery", key: true }, { value: money(sh.flat), label: "Flat shipping" }, { value: money(sh.freeFrom), label: "Free shipping from" }] };
}

/** I7: what to order and how, for one use case. */
export function planCard(u: UseCase | undefined): VizSection | null {
  if (!u) return null;
  return { id: "use-case", heading: `Planning an order for ${u.audience}`, icon: "users", paras: [u.plan],
    stats: [{ value: u.qty, label: "Typical order", key: true }], table: { head: ["Tip", ""], rows: u.tips.map((t, i) => [String(i + 1), t]) } };
}

/** A Zillions place as the kit names it, so the kit's datasets (keyed by the kit slug) are found. */
export function kitRef(p: Place): PlaceRef {
  const par = p.parent ? placeIndex().bySlug.get(p.parent) : undefined;
  const slug = (q: Place) => baseSlug(q.kind, q.country, q.regionName, q.name);
  return { slug: slug(p), name: p.name, lat: p.lat, lng: p.lng, kind: p.kind, parent: p.kind === "neighbourhood" && par ? slug(par) : null };
}
/** The kit blocks Zillions uses (shared list A1 to A3, A7, A9, A44 to A47, A51 where the kit holds them). */
export const PLACE_IDS = ["people", "age", "income", "languages", "climate", "bylaws", "holidays", "observances", "nearby"] as const;

export interface BoardInput { prices?: Priced[]; method?: Method; use?: UseCase; place?: Place }
/** The holidays and the heritage months are the same in every town of a province: they stand on the province's page. */
const idsOf = (p: Place) => (p.kind === "city" || p.kind === "neighbourhood" ? PLACE_IDS.filter((x) => x !== "holidays" && x !== "observances") : PLACE_IDS);
/** All the cards of a page, in page order, and the sources to print under them. `said` is the page's own text: a card leaves
 *  out a sentence the page already has. */
export function customerBoard(i: BoardInput, said = ""): { sections: VizSection[]; sources: Source[] } {
  const fresh = (s: VizSection): VizSection => ({ ...s, paras: s.paras?.map((p) => sentences(p).filter((x) => !said.includes(x)).join(" ")).filter(Boolean) });
  const own = [priceBreaks(i.prices), methodFacts(i.method), fabricFit(i.method), planCard(i.use), i.place ? turnaround(i.place) : null]   // the price box of every page says the usual delivery time already
    .filter((s): s is VizSection => !!s).map(fresh);
  // the kit finds a place's datasets by its kit slug; the nearby links keep Zillions' own slugs so they open our pages
  const near = i.place ? placeIndex().nearby(i.place, 8).map((q) => ({ slug: q.slug, name: q.name, lat: q.lat, lng: q.lng, kind: q.kind, parent: null })) : [];
  const loc = i.place ? placeBoard(makeCtx(kitRef(i.place), near), idsOf(i.place)) : { sections: [] as VizSection[], sources: [] as Source[] };
  const sources: Source[] = [...(i.prices?.length ? [ENGINE] : []), ...(i.method ? [GUIDE] : []), ...loc.sources];
  return { sections: [...own, ...loc.sections], sources };
}
