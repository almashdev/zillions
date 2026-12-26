// REQ-082: the print shops' pages, a separate tree: /shops, /shops/<method>/<angle>[/in/<place>]. Nothing here links to or names
// the customer side; no customer page links here. Own sitemaps. A place page is indexable only in a place that Zillions takes shops
// from and that has a local data card; a method and angle page is always indexable. Every other address is served noindex, follow.
import { fit, sayWithin } from "@/lib/pages";
import type { VizSection } from "@almash/kit/seo-viz";
import { makeCtx, placeBoard, type Source } from "@almash/kit/place-data";
import { JOB_FEATURES, STORE_FEATURES } from "@/lib/shop-network";
import { fabricFit, kitRef, methodFacts } from "./data-blocks";
import { METHODS, methodBySlug, type Method } from "./methods";
import { placeBySlug, placeIndex, placeLabel, SELLS_TO, type Place } from "./places";

/** The six methods the shop pages cover (owner approved 6 methods x 6 angles). */
export const SHOP_METHODS = ["screen-printing", "embroidery", "dtg", "dtf", "vinyl", "sublimation"] as const;
export const ANGLES = [
  { slug: "join-the-network", name: "Join the network", verb: "Join" },
  { slug: "get-orders", name: "Get orders", verb: "Get orders for" },
  { slug: "set-prices", name: "Set your prices", verb: "Set prices for" },
  { slug: "white-label", name: "White-label store", verb: "Run a white-label store for" },
  { slug: "equipment", name: "Equipment", verb: "Equipment for" },
  { slug: "payouts", name: "Payouts", verb: "Get paid for" }
] as const;
export type AngleSlug = (typeof ANGLES)[number]["slug"];
export interface ShopAddr { method: string; angle: AngleSlug; place: string | null }

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
export function parse(parts: string[]): ShopAddr | null {
  const p = [...parts]; let place: string | null = null;
  const at = p.lastIndexOf("in"); if (at >= 2 && at === p.length - 2) { place = p[at + 1]!; p.length = at; }
  if (p.length !== 2) return null;
  const [method, angle] = p;
  if (!(SHOP_METHODS as readonly string[]).includes(method!) || !ANGLES.some((a) => a.slug === angle) || (place !== null && !SLUG.test(place))) return null;
  return { method: method!, angle: angle as AngleSlug, place };
}
export const pathOf = (a: ShopAddr): string => `/shops/${a.method}/${a.angle}${a.place ? `/in/${a.place}` : ""}`;
/** Is this the address of a page of this tree. */
export const isPage = (path: string): boolean => { const a = path.startsWith("/shops/") ? parse(path.slice(7).split("/")) : null; return !!a && pathOf(a) === path && (!a.place || !!placeBySlug(a.place)); };
/** A shop is taken from the countries Zillions ships to (the same list as customer shipping). */
export const taken = (p: Place): boolean => SELLS_TO.has(p.cc);
let coreCache: { idx: object; set: Set<string> } | null = null;
const coreSet = (idx: ReturnType<typeof placeIndex>): Set<string> => (coreCache?.idx === idx ? coreCache.set : (coreCache = { idx, set: new Set(idx.core.map((p) => p.slug)) }).set);
export const indexable = (a: ShopAddr, place: Place | null, hasLocal: boolean, idx = placeIndex()): boolean => !a.place || (!!place && taken(place) && hasLocal && coreSet(idx).has(place.slug));

// ---- cards -------------------------------------------------------------------------------------------------
const GUIDE: Source = { name: "Zillions print shop programme", url: "/for-print-shops" };
const table = (head: [string, string], rows: string[][]) => ({ head, rows });
function angleCards(angle: AngleSlug, m: Method): VizSection[] {
  const facts = methodFacts(m); const fitCard = fabricFit(m);
  const steps: VizSection = { id: "how-a-job-runs", heading: "How a job runs", icon: "route", paras: ["Every job follows the same five steps, and you are paid when it ships."],
    timeline: [{ when: "1", title: "A job arrives", sub: JOB_FEATURES[0]! }, { when: "2", title: "Blanks reach you", sub: JOB_FEATURES[1]! }, { when: "3", title: "Proof approved", sub: JOB_FEATURES[2]! }, { when: "4", title: "You ship it", sub: JOB_FEATURES[5]! }, { when: "5", title: "You are paid", sub: JOB_FEATURES[4]! }] };
  switch (angle) {
    case "join-the-network": return [{ id: "what-you-get", heading: "What a shop gets", icon: "check", paras: ["The programme gives a shop work without selling."], table: table(["#", "What you get"], JOB_FEATURES.map((f, i) => [String(i + 1), f])) }, steps, ...(facts ? [facts] : [])];
    case "get-orders": return [{ id: "jobs-that-suit", heading: `Jobs that suit ${m.short}`, icon: "bag", paras: [`${m.name} is a good fit for these jobs, and a poor fit for the ones listed after them.`], table: table(["Good fit", "Pass on"], m.best.map((b, i) => [b, m.avoid[i] ?? ""])), stats: [{ value: m.minimum, label: "Minimum order", key: true }] }, steps];
    case "set-prices": return [{ id: "your-price", heading: "You set the price", icon: "dollar", paras: [JOB_FEATURES[3]!], stats: [{ value: m.setup, label: "Setup you price in", key: true }, { value: m.minimum, label: "Minimum order" }], table: table(["What you price", "Detail"], [["Colours", m.colours], ["Setup", m.setup], ["Minimum order", m.minimum]]) }, steps];
    case "white-label": return [{ id: "your-store", heading: "Your own store", icon: "building", paras: ["A shop can run its own branded store on the same catalogue."], table: table(["#", "What the store has"], STORE_FEATURES.map((f, i) => [String(i + 1), f])) }, ...(facts ? [facts] : [])];
    case "equipment": return [...(facts ? [facts] : []), ...(fitCard ? [fitCard] : []), { id: "setup-needs", heading: "What the method needs", icon: "wrench", paras: [m.how], stats: [{ value: m.minimum, label: "Minimum order", key: true }] }];
    case "payouts": return [{ id: "payout", heading: "How you are paid", icon: "card", paras: [JOB_FEATURES[4]!], stats: [{ value: "Interac e-Transfer", label: "Payout method", key: true }, { value: "Every shipped job", label: "Paid when" }] }, steps];
  }
}
export interface ShopPage { path: string; title: string; description: string; h1: string; lead: string; trail: Array<[string, string?]>; sections: VizSection[]; sources: Source[]; links: Array<{ href: string; label: string }> }
export function shopPage(a: ShopAddr, place: Place | null): ShopPage | null {
  const m = methodBySlug(a.method); const an = ANGLES.find((x) => x.slug === a.angle); if (!m || !an) return null;
  const loc = place ? ` in ${place.name}` : "";
  const core = `${an.verb} ${m.short}`; const h1 = `${an.verb} ${m.short}${place ? ` in ${placeLabel(place)}` : ""}`;
  const title = [`${core}${loc}`, `${core} for print shops${loc}`, `${core} for print shops`, `${core} as a print shop`].find((t) => t.length <= 49 && t.length >= 20) ?? fit(`${core} for print shops`, 49);
  const ok = !place || taken(place);
  const near = place ? placeIndex().nearby(place, 8).filter(taken).map((q) => ({ href: pathOf({ ...a, place: q.slug }), label: `${core} in ${q.name}` })) : [];
  const here = place && ok ? placeBoard(makeCtx(kitRef(place), []), ["people", "income"]) : { sections: [] as VizSection[], sources: [] as Source[] };
  const others = ANGLES.filter((x) => x.slug !== a.angle).map((x) => ({ href: pathOf({ ...a, angle: x.slug }), label: `${x.name} with ${m.short}` }));
  return {
    path: pathOf(a), title, h1, description: sayWithin(`${h1}. ${JOB_FEATURES[3]} ${m.how}`, 160),
    lead: `${an.name} for a print shop that does ${m.short}.${place && !ok ? ` We take shops in Canada and the United States today; ${place.country} is coming soon.` : ""}`,
    trail: [["Home", "/"], ["Print shops", "/shops"], [m.name, `/shops/${a.method}/join-the-network`], ...(place ? [[an.name, `/shops/${a.method}/${a.angle}`] as [string, string], [place.name] as [string]] : [[an.name] as [string]])],
    sections: [...angleCards(a.angle, m), ...here.sections], sources: [GUIDE, ...here.sources],
    links: [...others, ...near]
  };
}

// ---- sitemap addresses: every method and angle, in every core place with a local dataset ----------------------
export const CORE_FILE = 50_000;
export const bases = (): ShopAddr[] => SHOP_METHODS.flatMap((method) => ANGLES.map((an) => ({ method, angle: an.slug, place: null })));
export const basePaths = (): string[] => bases().map(pathOf);
export const localPlaces = (has: (slug: string) => boolean, idx = placeIndex()): Place[] => idx.core.filter((p) => taken(p) && has(p.slug));
export const coreCount = (places: readonly Place[]): number => bases().length * places.length;
export const coreFiles = (places: readonly Place[]): number => Math.ceil(coreCount(places) / CORE_FILE);
export const coreUrl = (places: readonly Place[], i: number): string => { const b = bases(); return pathOf({ ...b[i % b.length]!, place: places[Math.floor(i / b.length)]!.slug }); };
/** The addresses the grammar can serve: methods x angles x (1 + places). */
export const addressable = (): number => SHOP_METHODS.length * ANGLES.length * (1 + placeIndex().served.size);
export { METHODS, placeBySlug };
