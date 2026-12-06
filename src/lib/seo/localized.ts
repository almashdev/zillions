// Place, use-case and synonym variants of every SEO page (REQ-028). A page address is
//   <base page>[/for/<use case>][/in/<place>]
// and any method name in it may be one of its synonyms. Nothing here is stored: the page is built from the base page,
// the place tables and the use-case tables when it is asked for, so the addressable count is arithmetic.
//
// Indexing (the long-tail gate, as CarmaCars REQ-667): a base page, a use-case page, and a base page in a place of the
// core scope (Canada, its provinces and territories, Ontario's municipalities) are indexable and in the sitemaps.
// Every other combination is served at once with `noindex, follow` and linked from nearby places and place hubs, so
// a crawler can still walk it. Nothing here waits on a database or a gate, so a crawler is never answered with 503.
import { money, productBySlug, type ProductTerm } from "@/lib/seo-pages";
import { shippingFacts, speedDays } from "@/lib/seo-pages";
import { fit } from "@/lib/pages";
import { LOCATIONS, METHODS, methodBySlug, type Method } from "./methods";
import { BRANDS } from "./brands";
import { familyPaths, resolvePath, type SeoPage } from "./families";
import { placeBySlug, placeIndex, placeLabel, shipsTo, type Place } from "./places";
import { USE_CASES, ucBySlug, type UseCase } from "./usecases";


const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
/** "<core> in <place>" within 49 characters: the core is cut, never the place. */
const titleIn = (core: string, place: string, code?: string) => {
  const bare = core.replace(/^Custom /, "");
  for (const c of [core, bare, bare.replace(" with ", " ")]) for (const t of [code ? `${c} in ${place}, ${code}` : "", `${c} in ${place}`, `${c} ${place}`]) if (t && t.length <= 49 && t.length >= 20) return t;
  for (const c of [`Custom ${bare}`, `${bare} Custom Printing`]) for (const t of [`${c} in ${place}`, `${c} ${place}`]) if (t.length <= 49 && t.length >= 20) return t;
  const tail = ` in ${fit(place, 28)}`; return `${fit(core, 49 - tail.length)}${tail}`;
};
const pick = (...v: string[]) => v.find((x) => x.length <= 49 && x.length >= 20) ?? fit(v[v.length - 1]!, 49);

// ---- synonyms ------------------------------------------------------------------------------------------------
export const ALIASES: Map<string, { method: Method; text: string }> = (() => {
  const taken = new Set([...METHODS.map((m) => m.slug), ...LOCATIONS.map((l) => l.slug), ...BRANDS.map((b) => b.slug)]);
  const out = new Map<string, { method: Method; text: string }>();
  for (const m of METHODS) for (const s of m.synonyms) { const k = slugify(s); if (k && !taken.has(k) && !out.has(k)) out.set(k, { method: m, text: s }); }
  return out;
})();

// ---- use-case pages (a base family of their own) ---------------------------------------------------------------
const ucProducts = (u: UseCase) => u.products.map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p);
export function ucPage(u: UseCase): SeoPage {
  const path = `/for/${u.slug}`; const ps = ucProducts(u);
  return {
    path, title: pick(`${u.name}: Custom Merch Guide`, `Custom Merch for ${u.name}`), h1: `Custom merch for ${u.audience}`, trail: [["Home", "/"], ["Use cases", "/for"], [u.name]],
    description: fit(`Custom merch for ${u.audience}: what to order (${list(ps.slice(0, 3).map((p) => p.plural))}), how many (${u.qty}), the best decoration methods and where to put the design.`, 160),
    lead: `${u.plan} A typical order is ${u.qty}. The pages below price each item and method with the same engine the checkout uses.`,
    sections: [
      { h: "How to plan the order", ul: u.tips }, { h: "Best methods", ul: u.methods.map((s) => { const m = methodBySlug(s)!; return `${cap(m.short)}: ${m.best[0]!.toLowerCase()}.`; }) },
      { h: "Where to put the design", p: [`The usual places are ${list(u.placements.map((s) => LOCATIONS.find((l) => l.slug === s)!.name.toLowerCase()))}.`] }
    ],
    faqs: [{ question: `How many pieces should ${u.audience} order?`, answer: `Most orders are ${u.qty}. ${u.tips[0]}` }, { question: `Which decoration is best for ${u.audience}?`, answer: `${cap(methodBySlug(u.methods[0]!)!.short)} is the usual choice. ${methodBySlug(u.methods[0]!)!.best[0]}.` }],
    links: [{ title: `What ${u.audience} order`, links: ps.map((p) => ({ href: `${path}/${p.slug}`, label: `${cap(p.plural)} for ${u.audience}` })) }, { title: "Other use cases", links: USE_CASES.filter((o) => o.slug !== u.slug).map((o) => ({ href: `/for/${o.slug}`, label: o.name })) }],
    cta: { label: "Get a quote", href: `/quote?product=${ps[0]!.type}` }, facts: 12, price: 0
  };
}
export function ucProductPage(u: UseCase, p: ProductTerm): SeoPage | null {
  const m = u.methods.map((s) => methodBySlug(s)!).find((mm) => p.methods.some((v) => mm.via.includes(v))); if (!m) return null;
  const base = resolvePath(`/decoration/${m.slug}/${p.slug}`); if (!base) return null; const path = `/for/${u.slug}/${p.slug}`;
  return {
    ...base, path, title: pick(`${cap(p.plural)} for ${cap(u.audience)}`, `Custom ${p.plural} for ${u.audience}`, `${cap(p.plural)} for ${u.name}`), h1: `Custom ${p.plural} for ${u.audience}`,
    trail: [["Home", "/"], ["Use cases", "/for"], [u.name, `/for/${u.slug}`], [cap(p.plural)]],
    description: fit(`Custom ${p.plural} for ${u.audience}: ${u.qty}, the best method (${m.short}), where to put the design and the price at 12 to 1,000 pieces.`, 160),
    lead: `${u.plan} For ${u.audience}, ${p.plural} work best with ${list(u.methods.slice(0, 3).map((s) => methodBySlug(s)!.short))}. ${base.lead}`,
    sections: [{ h: `Planning ${p.plural} for ${u.audience}`, ul: u.tips }, ...base.sections],
    faqs: [{ question: `How many ${p.plural} should ${u.audience} order?`, answer: `Most orders are ${u.qty}. ${u.tips[0]}` }, ...base.faqs],
    links: [{ title: `More for ${u.audience}`, links: [{ href: `/for/${u.slug}`, label: `Custom merch for ${u.audience}` }, ...ucProducts(u).filter((q) => q.slug !== p.slug).map((q) => ({ href: `/for/${u.slug}/${q.slug}`, label: `${cap(q.plural)} for ${u.audience}` }))] }, ...base.links.slice(0, 1)]
  };
}
export const forPaths = (): string[] => USE_CASES.flatMap((u) => [`/for/${u.slug}`, ...ucProducts(u).filter((p) => ucProductPage(u, p)).map((p) => `/for/${u.slug}/${p.slug}`)]);


/** Shipping wording per place: Canada has a flat rate and provincial tax; the States ship too, priced at checkout. */
function shipWords(p: Place, label: string) {
  const ship = shippingFacts(); const std = speedDays()[1]!;
  if (p.cc === "US") return {
    short: "shipping to the States is quoted at checkout",
    hub: `Zillions prints and embroiders custom apparel in Toronto and ships it to the United States, including ${label}. Shipping is worked out at checkout from the weight and your address, and prices here are in Canadian dollars.`,
    lead: `Zillions ships to ${label}: shipping is worked out at checkout from the weight and your address, ${std.days[0]} to ${std.days[1]} business days in production at standard speed, and prices here are in Canadian dollars.`,
    sec: `Prices on this page are in Canadian dollars. Shipping to ${p.name} is worked out at checkout from the weight and your address.`,
    faq: `Yes. Shipping to ${label} is worked out at checkout. Prices are in Canadian dollars.`
  };
  return {
    short: `shipping from ${money(ship.flat)}, free from ${money(ship.freeFrom)}`,
    hub: `Zillions prints and embroiders custom apparel in Toronto and ships it across Canada, including ${label}. Shipping is ${money(ship.flat)} flat and free on orders of ${money(ship.freeFrom)} or more, and sales tax for your province is added at checkout.`,
    lead: `Zillions ships to ${label}: ${money(ship.flat)} flat, free from ${money(ship.freeFrom)}, ${std.days[0]} to ${std.days[1]} business days in production at standard speed, and sales tax for your province added at checkout.`,
    sec: `The price on this page is the same everywhere in Canada. Shipping to ${p.name} is ${money(ship.flat)}, free on orders of ${money(ship.freeFrom)} or more.`,
    faq: `Yes. Shipping to ${label} is ${money(ship.flat)} flat, free from ${money(ship.freeFrom)}.`
  };
}

// ---- place hubs ----------------------------------------------------------------------------------------------
export function placePage(p: Place): SeoPage {
  const idx = placeIndex(); const label = placeLabel(p); const sw = shipWords(p, label); const near = idx.nearby(p, 12); const kids = idx.children(p, 24); const around = idx.around(p, 12).filter((a) => a.km <= 40);
  const ships = shipsTo(p); const path = `/in/${p.slug}`;
  const topBases = ["/brands/gildan/hoodies", "/brands/gildan/t-shirts", "/decoration/screen-printing", "/decoration/embroidery", "/decoration/dtf", "/decoration/dtg", "/placement/left-chest", "/placement/back", "/for/team-uniforms", "/for/corporate-merch", "/for/events", "/for/school-spirit"];
  const trail: SeoPage["trail"] = [["Home", "/"], ["Places", "/in"], ...((p.kind === "city" || p.kind === "neighbourhood") && p.parent ? [[placeBySlug(p.parent)?.name ?? p.regionName, `/in/${p.parent}`] as [string, string]] : []), [p.name]];
  return {
    path, title: titleIn("Custom Apparel and Merch", p.name, p.regionCode || undefined), h1: `Custom apparel and merch in ${label}`, trail,
    description: fit(`Custom T-shirts, hoodies, hats and totes for ${label}: ${ships ? sw.short : "shipping there is coming soon"}, every decoration method and placement, priced online.`, 160),
    lead: ships ? sw.hub : `Zillions prints and embroiders custom apparel in Toronto and ships within Canada and the United States today. Shipping to ${p.country} is coming soon. You can still plan an order here and see every price.`,
    sections: [
      { h: `Ordering for ${p.name}`, p: [ships ? `Production takes ${speedDays()[1]!.days[0]} to ${speedDays()[1]!.days[1]} business days at standard speed, then the order ships to ${p.name}.` : `We do not ship to ${p.country} yet. Tell us on the quote form if you want to be told when we do.`] },
      { h: "Popular choices", p: [`Brands, methods, placements and use cases people ask for, priced here for ${p.name}.`] },
      ...(around.length ? [{ h: `Other areas close to ${p.name}`, p: [`These areas have no page of their own, and an order for any of them is priced and shipped the same way: ${around.map((a) => `${a.name} (${a.km < 1 ? "under 1 km" : `${Math.round(a.km)} km`})`).join(", ")}.`] }] : [])
    ],
    faqs: [{ question: `Do you ship custom merch to ${p.name}?`, answer: ships ? sw.faq : `Not yet. Shipping to ${p.country} is coming soon; today Zillions ships within Canada and the United States.` }],
    links: [
      { title: `Popular in ${p.name}`, links: topBases.map((b) => { const r = resolvePath(b) ?? ucPathPage(b); return { href: `${b}/in/${p.slug}`, label: `${r ? r.h1 : b} in ${p.name}` }; }) },
      ...(near.length ? [{ title: "Nearby places", links: near.map((q) => ({ href: `/in/${q.slug}`, label: `Custom merch in ${q.name}` })) }] : []),
      ...(kids.length ? [{ title: p.kind === "country" ? "Provinces and states" : "Cities", links: kids.map((q) => ({ href: `/in/${q.slug}`, label: `Custom merch in ${q.name}` })) }] : [])
    ],
    cta: { label: "Get a quote", href: "/quote" }, facts: 9, price: 0
  };
}
const ucPathPage = (path: string): SeoPage | null => { const [, , uc, pr] = path.split("/"); const u = uc ? ucBySlug(uc) : null; if (!u) return null; if (!pr) return ucPage(u); const p = productBySlug(pr); return p ? ucProductPage(u, p) : null; };

// ---- localising a base page ----------------------------------------------------------------------------------
const swap = (s: string, from: string, to: string) => s.replace(new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), (m) => (m[0] === m[0]!.toUpperCase() ? cap(to) : to));
function withAlias(page: SeoPage, a: { method: Method; text: string }, path: string): SeoPage {
  const f = (s: string) => swap(swap(s, a.method.short, a.text), a.method.name, cap(a.text));
  return { ...page, path, title: fit(f(page.title), 49), h1: f(page.h1), description: fit(f(page.description), 160), lead: f(page.lead),
    faqs: [{ question: `Is ${a.text} the same as ${a.method.short}?`, answer: `Yes. ${cap(a.text)} is another name for ${a.method.short}. ${a.method.how}` }, ...page.faqs.map((q) => ({ question: f(q.question), answer: f(q.answer) }))],
    trail: page.trail.map(([n, h]) => [f(n), h] as [string, string?]) };
}
function withUseCase(page: SeoPage, u: UseCase, path: string): SeoPage {
  const core = page.title.split(":")[0]!;
  return { ...page, path, title: titleIn(core, `${cap(u.audience)}`).replace(" in ", " for "), h1: `${page.h1} for ${u.audience}`,
    description: fit(`${page.h1} for ${u.audience}: ${u.qty}. ${page.description}`, 160), lead: `${u.plan} A typical order is ${u.qty}. ${page.lead}`,
    sections: [{ h: `Planning this for ${u.audience}`, ul: u.tips }, ...page.sections], faqs: [{ question: `Is this a good choice for ${u.audience}?`, answer: `${u.plan} Most orders are ${u.qty}.` }, ...page.faqs],
    trail: [...page.trail.slice(0, -1), [page.trail[page.trail.length - 1]![0], page.trail[page.trail.length - 1]![1]], [cap(u.name)]] as SeoPage["trail"],
    links: [{ title: `More for ${u.audience}`, links: [{ href: `/for/${u.slug}`, label: `Custom merch for ${u.audience}` }] }, ...page.links], facts: page.facts + 3 };
}
function withPlace(page: SeoPage, p: Place, path: string): SeoPage {
  const idx = placeIndex(); const label = placeLabel(p); const near = idx.nearby(p, 8); const ships = shipsTo(p); const sw = shipWords(p, label);
  const core = page.title.split(":")[0]!; const last = page.trail[page.trail.length - 1]!;
  const stem = path.slice(0, path.lastIndexOf("/in/"));
  return {
    ...page, path, title: titleIn(core, p.name, p.regionCode || undefined), h1: `${page.h1} in ${label}`,
    description: fit(`${page.h1} in ${label}. ${ships ? `${cap(sw.short)}.` : `Shipping to ${p.country} is coming soon.`} ${page.description}`, 160),
    lead: `${ships ? sw.lead : `Zillions ships within Canada and the United States today. Shipping to ${p.country} is coming soon, and the prices below are what a Canadian order costs.`} ${page.lead}`,
    sections: [{ h: `${ships ? "Shipping to" : "Ordering from"} ${p.name}`, p: [ships ? sw.sec : `We do not ship to ${p.country} yet. Use the quote form to be told when we do.`] }, ...page.sections],
    faqs: [{ question: `Do you ship to ${p.name}?`, answer: ships ? sw.faq : `Not yet. Shipping to ${p.country} is coming soon; today Zillions ships within Canada and the United States.` }, ...page.faqs],
    trail: [...page.trail.slice(0, -1), [last[0], stem], [p.name]] as SeoPage["trail"],
    links: [...(near.length ? [{ title: `${cap(core.toLowerCase())} near ${p.name}`, links: near.map((q) => ({ href: `${stem}/in/${q.slug}`, label: `${core} in ${q.name}` })) }] : []), { title: `More in ${p.name}`, links: [{ href: `/in/${p.slug}`, label: `Custom merch in ${p.name}` }, { href: stem, label: page.h1 }] }, ...page.links],
    facts: page.facts + 5
  };
}

// ---- resolving an address ------------------------------------------------------------------------------------
export interface Resolved { page: SeoPage; index: boolean }
let coreSet: Set<string> | null = null;
const CORE = (): Set<string> => (coreSet ??= new Set(placeIndex().core.map((p) => p.slug)));

export function resolveFull(path: string): Resolved | null {
  const segs = path.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean); if (segs.length === 0) return null;
  if (segs[0] === "in") { const p = segs.length === 2 ? placeBySlug(segs[1]!) : null; return p ? { page: { ...placePage(p), boardIn: { place: p } }, index: CORE().has(p.slug) } : null; }
  let placeSlug: string | null = null, ucSlug: string | null = null;
  const inAt = segs.lastIndexOf("in"); if (inAt >= 1 && inAt === segs.length - 2) { placeSlug = segs[inAt + 1]!; segs.length = inAt; }
  const forAt = segs.lastIndexOf("for"); if (forAt >= 1 && forAt === segs.length - 2) { ucSlug = segs[forAt + 1]!; segs.length = forAt; }
  const place = placeSlug ? placeBySlug(placeSlug) : null; if (placeSlug && !place) return null;
  const u = ucSlug ? ucBySlug(ucSlug) : null; if (ucSlug && !u) return null;
  let alias: { method: Method; text: string } | null = null;
  const canon = segs.map((s) => { const a = ALIASES.get(s); if (!a) return s; if (alias && alias.method !== a.method) return "\0"; alias = a; return a.method.slug; });
  if (canon.includes("\0")) return null;
  const canonPath = `/${canon.join("/")}`; const aliasPath = `/${segs.join("/")}`;
  let page: SeoPage | null = canon[0] === "for" ? ucPathPage(canonPath) : resolvePath(canonPath);
  if (!page) return null;
  if (alias) page = withAlias(page, alias, aliasPath);
  if (u) {
    const prod = canon.map((s) => productBySlug(s)).find((x) => !!x);
    if (canon[0] === "for" || (prod && !u.products.includes(prod.slug))) return null;
    page = withUseCase(page, u, `${aliasPath}/for/${u.slug}`);
  }
  if (place) page = withPlace(page, place, `${page.path}/in/${place.slug}`);
  page = { ...page, boardIn: ({ prices: page.prices?.rows, method: canon.map((s) => methodBySlug(s)).find((x) => !!x), use: u ?? undefined, place: place ?? undefined }) };
  const index = !alias && !u && (!place || CORE().has(place.slug));
  return { page, index };
}

// ---- counts and sitemap addresses ---------------------------------------------------------------------------------
export const basePaths = (): string[] => [...familyPaths(), ...forPaths()];
let baseCache: string[] | null = null;
export const bases = () => (baseCache ??= basePaths());
export const corePlaces = () => placeIndex().core;
export const CORE_FILE = 50_000;
export const coreCount = () => bases().length * corePlaces().length;
export const coreFiles = () => Math.ceil(coreCount() / CORE_FILE);
/** The i-th indexed address of the core: every base page in every core place. */
export const coreUrl = (i: number) => { const b = bases(), c = corePlaces(); return `${b[i % b.length]}/in/${c[Math.floor(i / b.length)]!.slug}`; };
/** How many addresses the grammar can serve: bases x synonyms x use cases x places (arithmetic, nothing is stored). */
export function addressable(): { bases: number; places: number; total: number; core: number } {
  const places = placeIndex().served.size; let total = 0;
  for (const b of bases()) {
    const segs = b.split("/").filter(Boolean); const prod = segs.map((s) => productBySlug(s)).find((x) => !!x);
    const m = segs.map((s) => methodBySlug(s)).find((x) => !!x); const aliasN = m ? 1 + m.synonyms.filter((s) => ALIASES.has(slugify(s))).length : 1;
    const ucN = segs[0] === "for" ? 1 : 1 + USE_CASES.filter((u) => !prod || u.products.includes(prod.slug)).length;
    total += aliasN * ucN * (1 + places);
  }
  return { bases: bases().length, places, total: total + places, core: coreCount() };
}
