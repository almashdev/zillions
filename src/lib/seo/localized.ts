// Place, use-case and synonym variants of every SEO page (REQ-028). A page address is
//   <base page>[/for/<use case>][/in/<place>]
// and any method name in it may be one of its synonyms. Nothing here is stored: the page is built from the base page,
// the place tables and the use-case tables when it is asked for, so the addressable count is arithmetic.
//
// Every page is offered to search (REQ-134): it says index, names itself and is in one sitemap file (src/lib/seo/sitemap-parts.ts).
// A method's other name (silkscreen printing) is not a page: it moves for good to the method's own address, which names it.
// Nothing here waits on a database or a gate, so a crawler is never answered with 503.
import { fromPrice, money, priceAt, PRODUCT_TYPES, productBySlug, type ProductTerm } from "@/lib/seo-pages";
import { METHOD_LABEL } from "@/lib/site-seo";
import { shippingFacts, speedDays } from "@/lib/seo-pages";
import { fit, sayWithin } from "@/lib/pages";
import { LOCATIONS, METHODS, methodBySlug, type Method } from "./methods";
import { BRANDS } from "./brands";
import { familyPaths, resolvePath, viaFor, type SeoPage } from "./families";
import { placeBySlug, placeIndex, placeLabel, shipsTo, closedNote, SELLS_TO, type Place } from "./places";
import { USE_CASES, ucBySlug, type UseCase } from "./usecases";
import { coresOf, titled, titleOf } from "./titles";


const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const pick = (...v: string[]) => v.find((x) => x.length <= 49 && x.length >= 20) ?? fit(v[v.length - 1]!, 49);

// ---- synonyms ------------------------------------------------------------------------------------------------
/** The address of a synonym and the method it moves to. */
export const ALIASES: Map<string, Method> = (() => {
  const taken = new Set([...METHODS.map((m) => m.slug), ...LOCATIONS.map((l) => l.slug), ...BRANDS.map((b) => b.slug)]);
  const out = new Map<string, Method>();
  for (const m of METHODS) for (const s of m.synonyms) { const k = slugify(s); if (k && !taken.has(k) && !out.has(k)) out.set(k, m); }
  return out;
})();

// ---- use-case pages (a base family of their own) ---------------------------------------------------------------
const ucProducts = (u: UseCase) => u.products.map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p);
/** The first method of a use case that works on a product, with the priced method behind it. */
const ucMethod = (u: UseCase, p: ProductTerm) => { for (const s of u.methods) { const m = methodBySlug(s)!; const via = viaFor(m, p); if (via && m.priced) return { m, via }; } return null; };
export function ucPage(u: UseCase): SeoPage {
  const path = `/for/${u.slug}`; const ps = ucProducts(u);
  const first = ps.map((p) => { const o = ucMethod(u, p); return o?.m.priced ? { p, m: o.m, via: o.via, x: priceAt(p.type, o.via, 50) } : null; }).find((x) => !!x) ?? null;
  return {
    path, title: pick(`${u.name}: Custom Merch Guide`, `Custom Merch for ${u.name}`), h1: `Custom merch for ${u.audience}`, trail: [["Home", "/"], ["Use cases", "/for"], [u.name]],
    description: sayWithin(`Custom merch for ${u.audience}: what to order (${list(ps.slice(0, 3).map((p) => p.plural))}), how many (${u.qty}), the best decoration methods and where to put the design.`, 160),
    lead: `${u.plan} Most orders are ${u.qty}.${first ? ` At 50 pieces, ${first.p.plural} with ${first.m.short} cost ${money(first.x.perPieceAllIn)} each, garment and setup included.` : ""}`,
    grid: { caption: `What ${u.audience} order, and what it costs`, head: ["Product", "Method", "Each at 24", "Each at 100"], rows: ps.map((p) => { const o = ucMethod(u, p); if (!o) return null; const at = (q: number) => (o.m.priced ? money(priceAt(p.type, o.via, q).perPieceAllIn) : "Quote on request"); return [cap(p.plural), cap(o.m.short), at(24), at(100)]; }).filter((x): x is string[] => !!x) },
    sections: [
      { h: "How to plan the order", ul: u.tips }, { h: "Best methods", ul: u.methods.map((s) => { const m = methodBySlug(s)!; return `${cap(m.short)}: ${m.best[0]!.charAt(0).toLowerCase()}${m.best[0]!.slice(1)}.`; }) },
      { h: "Where to put the design", p: [`The usual places are ${list(u.placements.map((s) => LOCATIONS.find((l) => l.slug === s)!.name.toLowerCase()))}.`] }
    ],
    faqs: [{ question: `How many pieces should ${u.audience} order?`, answer: `Most orders are ${u.qty}. ${u.tips[0]}` }, { question: `Which decoration is best for ${u.audience}?`, answer: `${cap(methodBySlug(u.methods[0]!)!.short)} is the usual choice. ${methodBySlug(u.methods[0]!)!.best[0]}.` }],
    links: [{ title: `What ${u.audience} order`, links: ps.map((p) => ({ href: `${path}/${p.slug}`, label: `${cap(p.plural)} for ${u.audience}` })) }, ...(u.slug === "corporate-merch" ? [{ title: "Ready to order", links: [{ href: "/bundles", label: "Corporate Gift Set and other bundles" }] }] : []), { title: "Other use cases", links: USE_CASES.filter((o) => o.slug !== u.slug).map((o) => ({ href: `/for/${o.slug}`, label: o.name })) }],
    cta: { label: "Get a quote", href: `/quote?product=${ps[0]!.type}` }, calc: first ? { type: first.p.type, method: first.via } : undefined, art: { product: ps[0]!.type, placement: u.placements[0], method: first?.via }, facts: 12, price: first?.x.total ?? 0
  };
}
export function ucProductPage(u: UseCase, p: ProductTerm): SeoPage | null {
  const m = u.methods.map((s) => methodBySlug(s)!).find((mm) => p.methods.some((v) => mm.via.includes(v))); if (!m) return null;
  const base = resolvePath(`/decoration/${m.slug}/${p.slug}`); if (!base) return null; const path = `/for/${u.slug}/${p.slug}`;
  return {
    ...base, path, title: pick(`Custom ${titled(p.plural)} for ${titled(u.audience)}`, `${titled(p.plural)} for ${titled(u.audience)}`, `Custom ${p.plural} for ${u.audience}`, `${cap(p.plural)} for ${u.name}`), h1: `Custom ${p.plural} for ${u.audience}`,
    trail: [["Home", "/"], ["Use cases", "/for"], [u.name, `/for/${u.slug}`], [cap(p.plural)]],
    description: sayWithin(`Custom ${p.plural} for ${u.audience}: ${u.qty}, the best method (${m.short}), where to put the design and the price at 12 to 1,000 pieces.`, 160),
    lead: `${u.plan} Most orders are ${u.qty}. ${base.lead.split(". ").slice(0, 1).join(". ").replace(/\.$/, "")}.`,
    sections: [{ h: `Planning ${p.plural} for ${u.audience}`, ul: u.tips }, ...base.sections], art: { product: p.type, placement: u.placements[0], method: base.art?.method },
    faqs: [{ question: `How many ${p.plural} should ${u.audience} order?`, answer: `Most orders are ${u.qty}. ${u.tips[0]}` }, ...base.faqs],
    links: [{ title: `More for ${u.audience}`, links: [{ href: `/for/${u.slug}`, label: `Custom merch for ${u.audience}` }, ...ucProducts(u).filter((q) => q.slug !== p.slug).map((q) => ({ href: `/for/${u.slug}/${q.slug}`, label: `${cap(q.plural)} for ${u.audience}` }))] }, ...base.links.slice(0, 1)]
  };
}
export const forPaths = (): string[] => USE_CASES.flatMap((u) => [`/for/${u.slug}`, ...ucProducts(u).filter((p) => ucProductPage(u, p)).map((p) => `/for/${u.slug}/${p.slug}`)]);


/** Shipping wording for a place the checkout ships to. */
function shipWords(p: Place, label: string) {
  const ship = shippingFacts(); const std = speedDays()[1]!; const cost = `${money(ship.flat)} flat, free from ${money(ship.freeFrom)}`;
  return {
    short: `shipping ${cost}`,
    line: `Delivered to ${p.name} in ${std.days[0]} to ${std.days[1]} business days. Shipping is ${cost}.`,
    faq: `Yes. Shipping to ${label} is ${cost}. An order takes ${std.days[0]} to ${std.days[1]} business days at standard speed, counted from the day you order.`
  };
}
/** What the page says of a place the checkout does not ship to yet. */
const notYet = closedNote;
const notYetShort = (p: Place) => (SELLS_TO.has(p.cc) ? "order by quote request" : "shipping there is coming soon");

/** The opening price line of a place hub. */
const hubPrice = () => { const [t, h] = [fromPrice(PRODUCT_TYPES[0]!, 50), fromPrice(PRODUCT_TYPES[1]!, 50)]; return `At 50 pieces a T-shirt costs from ${money(t.perPiece)} and a hoodie from ${money(h.perPiece)}, garment, print and setup included.`; };

// ---- place hubs ----------------------------------------------------------------------------------------------
export function placePage(p: Place): SeoPage {
  const idx = placeIndex(); const label = placeLabel(p); const sw = shipWords(p, label); const near = idx.nearby(p, 12); const kids = idx.children(p, 24); const around = idx.around(p, 12).filter((a) => a.km <= 40);
  const ships = shipsTo(p); const path = `/in/${p.slug}`;
  const topBases = ["/brands/gildan/hoodies", "/brands/gildan/t-shirts", "/decoration/screen-printing", "/decoration/embroidery", "/decoration/dtf", "/decoration/dtg", "/placement/left-chest", "/placement/back", "/for/team-uniforms", "/for/corporate-merch", "/for/events", "/for/school-spirit", "/decoration/embroidery/polos", "/decoration/embroidery/snapback-hats", "/decoration/embroidery/fitted-hats", "/decoration/embroidery/jackets", "/decoration/screen-printing/crewnecks", "/decoration/screen-printing/long-sleeve-shirts", "/decoration/screen-printing/tote-bags"];
  const trail: SeoPage["trail"] = [["Home", "/"], ["Places", "/in"], ...((p.kind === "city" || p.kind === "neighbourhood") && p.parent ? [[placeBySlug(p.parent)?.name ?? p.regionName, `/in/${p.parent}`] as [string, string]] : []), [p.name]];
  return {
    path, title: titleOf(["Custom Apparel and Merch", "Custom Merch"], p), rawTitle: true, h1: `Custom apparel and merch in ${label}`, trail,
    description: sayWithin(`Custom T-shirts, hoodies, hats and totes in ${label}: ${ships ? sw.short : notYetShort(p)}, every decoration method and placement, priced online.`, 160),
    lead: ships ? `Custom T-shirts, hoodies, hats and totes delivered to ${label}. ${hubPrice()}` : `${notYet(p)} ${hubPrice()}`, placeLine: ships ? sw.line : undefined,
    sections: [
      ...(ships ? [] : [{ h: `Ordering for ${p.name}`, p: ["Tell us on the quote form if you want to hear when we start to ship there."] }]),
      ...(around.length ? [{ h: `Also delivered near ${p.name}`, p: [`The price and the shipping are the same for: ${around.map((a) => `${a.name} (${a.km < 1 ? "under 1 km" : `${Math.round(a.km)} km`})`).join(", ")}.`] }] : [])
    ],
    faqs: [{ question: `Do you ship custom merch to ${p.name}?`, answer: ships ? sw.faq : closedNote(p) }, { question: `How much does custom merch cost in ${p.name}?`, answer: `${hubPrice()} The price is the same everywhere in Canada.` }],
    grid: { caption: `What custom merch costs${ships ? ` in ${p.name}` : ""}`, head: ["Product", "Each at 24", "Each at 50", "Each at 100"], rows: PRODUCT_TYPES.map((t) => [cap(t.plural), ...[24, 50, 100].map((q) => { const f = fromPrice(t, q); return `${money(f.perPiece)}, ${METHOD_LABEL[f.method]}`; })]) },
    links: [
      { title: `Popular in ${p.name}`, links: topBases.map((b) => { const r = resolvePath(b) ?? ucPathPage(b); return { href: `${b}/in/${p.slug}`, label: `${r ? r.h1 : b} in ${p.name}` }; }) },
      ...(near.length ? [{ title: "Nearby places", links: near.map((q) => ({ href: `/in/${q.slug}`, label: `Custom merch in ${q.name}` })) }] : []),
      ...(kids.length ? [{ title: p.kind === "country" ? "Provinces and states" : "Cities", links: kids.map((q) => ({ href: `/in/${q.slug}`, label: `Custom merch in ${q.name}` })) }] : [])
    ],
    cta: { label: "Get a quote", href: "/quote" }, calc: { type: "t-shirt", method: "screen_print" }, art: { product: "t-shirt", method: "screen_print" }, facts: 9, price: fromPrice(PRODUCT_TYPES[0]!, 50).total
  };
}
const ucPathPage = (path: string): SeoPage | null => { const [, , uc, pr] = path.split("/"); const u = uc ? ucBySlug(uc) : null; if (!u) return null; if (!pr) return ucPage(u); const p = productBySlug(pr); return p ? ucProductPage(u, p) : null; };

// ---- localising a base page ----------------------------------------------------------------------------------
function withUseCase(page: SeoPage, u: UseCase, path: string): SeoPage {
  return { ...page, path, h1: `${page.h1} for ${u.audience}`,
    description: sayWithin(`${page.h1} for ${u.audience}: ${u.qty}. ${page.description}`, 160), lead: `${u.plan} Most orders are ${u.qty}. ${page.lead}`,
    sections: [{ h: `Planning this for ${u.audience}`, ul: u.tips }, ...page.sections], faqs: [{ question: `Is this a good choice for ${u.audience}?`, answer: `${u.plan} Most orders are ${u.qty}.` }, ...page.faqs],
    trail: [...page.trail.slice(0, -1), [page.trail[page.trail.length - 1]![0], page.trail[page.trail.length - 1]![1]], [cap(u.name)]] as SeoPage["trail"],
    links: [{ title: `More for ${u.audience}`, links: [{ href: `/for/${u.slug}`, label: `Custom merch for ${u.audience}` }] }, ...page.links], facts: page.facts + 3 };
}
function withPlace(page: SeoPage, p: Place, path: string): SeoPage {
  const idx = placeIndex(); const label = placeLabel(p); const near = idx.nearby(p, 8); const ships = shipsTo(p); const sw = shipWords(p, label);
  const core = page.title.split(":")[0]!; const last = page.trail[page.trail.length - 1]!;
  const stem = path.slice(0, path.lastIndexOf("/in/"));
  return {
    ...page, path, h1: `${page.h1} in ${label}`,
    description: sayWithin(`${page.h1} in ${label}. ${ships ? `${cap(sw.short)}.` : `${cap(notYetShort(p))}.`} ${page.description}`, 160),
    lead: ships ? page.lead : `${notYet(p)} ${page.lead}`, placeLine: ships ? sw.line : undefined,
    sections: ships ? page.sections : [{ h: `Ordering from ${p.name}`, p: ["Use the quote form to be told when we start to ship there."] }, ...page.sections],
    faqs: [{ question: `Do you ship to ${p.name}?`, answer: ships ? sw.faq : closedNote(p) }, ...page.faqs],
    trail: [...page.trail.slice(0, -1), [last[0], stem], [p.name]] as SeoPage["trail"],
    links: [...(near.length ? [{ title: `Near ${p.name}`, links: near.map((q) => ({ href: `${stem}/in/${q.slug}`, label: `${core} in ${q.name}` })) }] : []), { title: `More in ${p.name}`, links: [{ href: `/in/${p.slug}`, label: `Custom merch in ${p.name}` }, { href: stem, label: page.h1 }] }, ...page.links],
    facts: page.facts + 5
  };
}

// ---- resolving an address ------------------------------------------------------------------------------------
export function resolveFull(path: string): SeoPage | null {
  const segs = path.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean); if (segs.length === 0) return null;
  if (segs[0] === "in") { const p = segs.length === 2 ? placeBySlug(segs[1]!) : null; return p ? { ...placePage(p), boardIn: { place: p } } : null; }
  let placeSlug: string | null = null, ucSlug: string | null = null;
  const inAt = segs.lastIndexOf("in"); if (inAt >= 1 && inAt === segs.length - 2) { placeSlug = segs[inAt + 1]!; segs.length = inAt; }
  const forAt = segs.lastIndexOf("for"); if (forAt >= 1 && forAt === segs.length - 2) { ucSlug = segs[forAt + 1]!; segs.length = forAt; }
  const place = placeSlug ? placeBySlug(placeSlug) : null; if (placeSlug && !place) return null;
  const u = ucSlug ? ucBySlug(ucSlug) : null; if (ucSlug && !u) return null;
  const base = `/${segs.join("/")}`;
  let page: SeoPage | null = segs[0] === "for" ? ucPathPage(base) : resolvePath(base);
  if (!page) return null;
  if (u) { if (!usesOf(base).includes(u)) return null; page = withUseCase(page, u, `${base}/for/${u.slug}`); }
  if (place) page = withPlace(page, place, `${page.path}/in/${place.slug}`);
  if (u || place) page = { ...page, title: titleOf(coresOf(segs, u ?? (segs[0] === "for" ? ucBySlug(segs[1]!) ?? null : null)), place), rawTitle: true };
  return { ...page, boardIn: { prices: page.prices?.rows, method: segs.map((s) => methodBySlug(s)).find((x) => !!x), use: u ?? undefined, place: place ?? undefined } };
}

// ---- what there is ------------------------------------------------------------------------------------------------
export const basePaths = (): string[] => [...familyPaths(), ...forPaths()];
let baseCache: string[] | null = null;
export const bases = () => (baseCache ??= basePaths());
const usesByProduct = new Map<string, UseCase[]>();
/** The use cases a base page is written for: the ones that order its garment, or all of them when it names none. */
export function usesOf(base: string): readonly UseCase[] {
  const segs = base.split("/").filter(Boolean); if (segs[0] === "for") return [];
  const product = segs.map((s) => productBySlug(s)).find((x) => !!x)?.slug ?? "";
  return usesByProduct.get(product) ?? usesByProduct.set(product, USE_CASES.filter((u) => !product || u.products.includes(product))).get(product)!;
}
/** How many pages there are: every base page, alone and for its use cases, alone and in every served place, and the place hubs
 *  (arithmetic, nothing is stored). */
export function addressable(): { bases: number; places: number; total: number } {
  const places = placeIndex().offered.length; const own = bases().reduce((n, b) => n + 1 + usesOf(b).length, 0);
  return { bases: bases().length, places, total: own * (1 + places) + places };
}
