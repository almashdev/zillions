// Programmatic SEO page families for brands, decoration methods, products, locations and comparisons (REQ-028).
// Every page is built from the data in ./brands and ./methods plus the price engine, so each page states facts that
// differ from every other page: its own price table, the fabric fit of that brand or product, the sizes of that location.
import { calculateLineItemPrice } from "@/lib/pricing/engine";
import { fit, sayWithin } from "@/lib/pages";
import { METHOD_LABEL, QTY_BANDS } from "@/lib/site-seo";
import { money, PRODUCT_TYPES, productBySlug, type Priced, type ProductTerm } from "@/lib/seo-pages";
import type { BoardInput } from "./data-blocks";
import type { DecorationConfig } from "@/lib/pricing/types";
import type { PrintLocation, PrintMethod, ProductType } from "@/types/database";
import { BRANDS, brandBySlug, type Brand, type Fabric } from "./brands";
import { FIT_WORDS, LOCATIONS, METHODS, locationBySlug, methodBySlug, type Fit, type Location, type Method } from "./methods";

export interface Section { h: string; p?: string[]; ul?: string[] }
export interface Grid { caption: string; head: string[]; rows: string[][] }
export interface SeoPage {
  path: string; title: string; description: string; h1: string; lead: string; trail: Array<[string, string?]>;
  sections: Section[]; prices?: { rows: Priced[]; caption: string }; grid?: Grid;
  faqs: Array<{ question: string; answer: string }>; links: Array<{ title: string; links: Array<{ href: string; label: string }> }>;
  cta: { label: string; href: string }; facts: number; price: number;
  /** What the price calculator on the page opens on; a page whose method has no online price has none. */
  calc?: { type: string; method: PrintMethod; brand?: string; size?: "small" | "medium" | "large" };
  /** The garment drawn at the top: the product, where the design sits and how it is made. */
  art?: { product: string; placement?: string; method?: PrintMethod };
  /** One line for the place, when the page is about one (src/lib/seo/localized.ts). */
  placeLine?: string;
  /** The title stands without the site's name after it (a crossed page needs the room for its choices). */
  rawTitle?: boolean;
  /** REQ-082: what the data cards of the page are built from (src/lib/seo/data-blocks.ts); the cards are built when the page renders. */
  boardIn?: BoardInput;
}

const low1 = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const pick = (...v: string[]) => v.find((x) => x.length <= 49 && x.length >= 20) ?? fit(v[v.length - 1]!, 49);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const FIT_RANK: Record<Fit, number> = { limited: 0, good: 1, great: 2 };
const FIT_WORD: Record<Fit, string> = { great: "an excellent fit", good: "a good fit", limited: "a limited fit" };
const FABRIC_WORD: Record<Fabric, string> = { cotton: "cotton", blend: "cotton-polyester blends", poly: "polyester" };
const TIER_WORD = { value: "a value-priced", mid: "a mid-priced", premium: "a premium" } as const;

// ---- price helpers --------------------------------------------------------------------------------------------
export function priceLoc(type: string, method: PrintMethod, quantity: number, locs: PrintLocation[], size: "small" | "medium" | "large"): Priced {
  const base = { locations: locs, printSize: size, quantity };
  const cfg: DecorationConfig = method === "screen_print" ? { ...base, method, colorCount: 1 } : method === "embroidery" ? { ...base, method, stitchCount: 5000, threadColors: 1 } : { ...base, method };
  const b = calculateLineItemPrice(type as ProductType, cfg, "standard");
  return { quantity, unit: b.unitPrice, setup: Math.round((b.lineTotal - b.unitPrice * quantity) * 100) / 100, total: b.lineTotal, perPieceAllIn: Math.round((b.lineTotal / quantity) * 100) / 100, garment: b.garmentUnitPrice, decoration: b.decorationPricePerPiece };
}
const rowsFor = (type: string, via: PrintMethod, locs: PrintLocation[] = ["front"], size: "small" | "medium" | "large" = "medium") => QTY_BANDS.map((q) => priceLoc(type, via, q, locs, size));
const at50 = (p: ProductTerm, via: PrintMethod, locs: PrintLocation[] = ["front"], size: "small" | "medium" | "large" = "medium") => priceLoc(p.type, via, 50, locs, size);

export const viaFor = (m: Method, p: ProductTerm): PrintMethod | null => m.via.find((v) => p.methods.includes(v)) ?? null;
const QUOTE = "Quote on request";
/** What the listed price is for, so a figure is never read as the price of every design. */
const ASSUME: Record<PrintMethod, string> = { screen_print: "one ink colour", embroidery: "a logo of about 5,000 stitches", dtf: "a full-colour print up to 10 inches wide", dtg: "a full-colour print up to 10 inches wide on a light garment" };
const priceNote = (m: Method, via: PrintMethod) => (m.priced ? `That is for ${ASSUME[via]} in one place.` : `${cap(m.short)} is quote on request: a person prices it from your artwork, garment and quantity, so there is no online price yet.`);
const price50 = (m: Method, p: ProductTerm, via: PrintMethod) => (m.priced ? at50(p, via) : null);

const setupWords = (x: Priced) => (x.setup > 0 ? `, plus ${money(x.setup)} setup per order` : ", with no setup fee");
/** A brand's garment has its own price, so a brand page states the decoration price and sends the garment to the quote. */
const decoLine = (what: string, m: Method, x: Priced) => `Decorating ${what} with ${m.short} costs ${money(x.decoration)} a piece at 50 pieces${setupWords(x)}.`;
const ownPrice = (b: Brand, p: ProductTerm) => `The ${b.name} garment is priced on your quote, once you pick the style and colour. The all-in figures here use our standard ${p.singular} at ${money(at50(p, p.methods[0]!).garment)}.`;
const quoteHref = (p: ProductTerm, m: PrintMethod | null, b?: Brand) => `/quote?product=${p.type}${m ? `&method=${m}` : ""}${b ? `&style=${encodeURIComponent(`${b.name} ${p.singular}`)}` : ""}`;
const calcOf = (p: ProductTerm, m: Method, via: PrintMethod, b?: Brand) => (m.priced ? { type: p.type, method: via, ...(b ? { brand: b.name } : {}) } : undefined);
const FIT_VERB: Record<Fit, string> = { great: "suits", good: "works on", limited: "has limits on" };

// ---- validity -------------------------------------------------------------------------------------------------
const fabricOk = (b: Brand, m: Method) => (m.slug === "sublimation" ? b.fabrics.includes("poly") : m.slug === "dtg" ? b.fabrics.some((f) => f !== "poly") : true);
export const mpOk = (m: Method, pSlug: string) => { const p = productBySlug(pSlug); return !!p && m.products.includes(pSlug) && viaFor(m, p) !== null; };
export const brandProducts = (b: Brand) => b.products.map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p);
export const brandMethods = (b: Brand) => METHODS.filter((m) => fabricOk(b, m) && b.products.some((s) => mpOk(m, s)));
export const brandProductMethods = (b: Brand, pSlug: string) => (b.products.includes(pSlug) ? METHODS.filter((m) => fabricOk(b, m) && mpOk(m, pSlug)) : []);
const bestFit = (b: Brand, m: Method): Fit => b.fabrics.map((f) => m.fit[f]).sort((x, y) => FIT_RANK[y] - FIT_RANK[x])[0]!;
const fitSentence = (b: Brand, m: Method) => b.fabrics.map((f) => m.fitNote[f]).join(" ");
const locsFor = (pSlug: string) => LOCATIONS.filter((l) => l.products.includes(pSlug));
const locOk = (l: Location, pSlug: string, mSlug?: string) => l.products.includes(pSlug) && (!mSlug || l.suits.includes(mSlug));

// ---- copy ----------------------------------------------------------------------------------------------------
const synonymQ = (m: Method) => ({ question: `Is ${m.short} the same as ${m.synonyms[0]}?`, answer: `Yes. ${cap(list(m.synonyms.slice(0, 3)))} are other names for ${m.short}. The method, the garments it suits and the way we price it are the same.` });
const disclaimer = (b?: Brand) => `Brand names are used only to describe the blank you ask for. Zillions is not affiliated with or endorsed by ${b?.name ?? "them"}. We confirm the exact style, colours, stock and price on your quote before you pay.${b?.generic ? " Fabric varies by style, so the fit shown is for typical blanks of this kind." : ""}`;

export function brandPage(b: Brand): SeoPage {
  const prods = brandProducts(b), meths = brandMethods(b);
  const cheapest = prods.map((p) => ({ p, via: p.methods[0]! })).flatMap(({ p }) => meths.filter((m) => m.priced).map((m) => viaFor(m, p) && mpOk(m, p.slug) ? { p, m, via: viaFor(m, p)!, x: at50(p, viaFor(m, p)!) } : null)).filter((v): v is NonNullable<typeof v> => !!v).sort((a, c) => a.x.total - c.x.total)[0]!;
  const lead = prods[0]!;
  const path = `/brands/${b.slug}`; const greats = meths.filter((m) => bestFit(b, m) === "great").length ? meths.filter((m) => bestFit(b, m) === "great") : meths.slice(0, 1);
  const rows = rowsFor(cheapest.p.type, cheapest.via);
  const gridRows = meths.map((m) => { const p = prods.find((q) => mpOk(m, q.slug))!; const v = viaFor(m, p)!; return [m.name, cap(FIT_WORD[bestFit(b, m)]), m.priced ? `${money(at50(p, v).perPieceAllIn)} (${p.singular})` : QUOTE]; });
  return {
    path, title: pick(`Custom ${b.name} Apparel Printing and Embroidery`, `Custom ${b.name} Apparel Printing`, `Custom ${b.name} Apparel`), h1: `Custom ${b.name} printing and embroidery`, trail: [["Home", "/"], ["Brands", "/brands"], [b.name]],
    description: sayWithin(`Decorate ${b.name} ${list(prods.slice(0, 3).map((p) => p.plural))} with ${list(meths.slice(0, 3).map((m) => m.short))}. Decoration from ${money(cheapest.x.decoration)} a piece at 50 pieces.`, 160),
    lead: `${b.name} ${b.note}. ${decoLine(`${b.name} ${cheapest.p.plural}`, cheapest.m, cheapest.x)} ${ownPrice(b, cheapest.p)}`,
    sections: [
      { h: `What ${b.name} makes that you can decorate`, p: [`${b.name} is ${TIER_WORD[b.tier]} brand in the blank apparel market${b.generic ? ". Fabric varies by style, so the method fit below is for typical blanks of this kind." : `, working mostly in ${list(b.fabrics.map((f) => FABRIC_WORD[f]))}. That fabric decides which decoration methods look best.`}`, `${cap(list(prods.map((p) => p.plural)))} are the pieces people usually ask for from ${b.name}.`] },
      { h: `Which decoration works on ${b.name}`, p: [`The table shows how well each method suits this fabric and what a piece costs at 50 pieces on our standard garment. Methods that cannot work on the fabric are left out.`, "A person prices the methods marked quote on request from your artwork."] },
      { h: "Good to know", p: [disclaimer(b)] }
    ],
    prices: { rows, caption: `Our standard ${cheapest.p.singular} with ${cheapest.m.short}, by quantity (CAD, before tax)` },
    grid: { caption: `Ways to decorate ${b.name}`, head: ["Method", "Fit for this fabric", "All in at 50, standard garment"], rows: gridRows },
    faqs: [
      { question: `Can you print or embroider ${b.name}?`, answer: `Yes. Ask for ${b.name} on a quote with your quantity and artwork. We confirm the exact style, colours and stock before you pay.` },
      { question: `Which method is best for ${b.name}?`, answer: `${b.generic ? "It depends on the style you pick." : `${b.name} works mostly in ${list(b.fabrics.map((f) => FABRIC_WORD[f]))}.`} ${cap(list(greats.slice(0, 3).map((m) => m.short)))} ${greats.length > 1 ? "suit" : "suits"} that fabric best.` },
      { question: `How much does decorated ${b.name} cost?`, answer: `${decoLine(`${b.name} ${cheapest.p.plural}`, cheapest.m, cheapest.x)} ${priceNote(cheapest.m, cheapest.via)} ${ownPrice(b, cheapest.p)}` }
    ],
    links: [
      { title: `${b.name} by product`, links: prods.map((p) => ({ href: `${path}/${p.slug}`, label: `Custom ${b.name} ${p.plural}` })) },
      { title: `${b.name} by decoration method`, links: meths.map((m) => ({ href: `${path}/${m.slug}`, label: `${b.name} with ${m.short}` })) },
      { title: "Similar brands", links: similarBrands(b).map((o) => ({ href: `/brands/${o.slug}`, label: `Custom ${o.name} apparel` })) }
    ],
    cta: { label: `Quote ${b.name}`, href: quoteHref(lead, null, b) }, calc: { type: cheapest.p.type, method: cheapest.via, brand: b.name }, art: { product: cheapest.p.type, method: cheapest.via }, facts: 8 + rows.length + gridRows.length, price: cheapest.x.total
  };
}

export function similarBrands(b: Brand, n = 9): Brand[] {
  const shared = (o: Brand) => o.products.filter((p) => b.products.includes(p)).length + (o.tier === b.tier ? 1 : 0);
  return BRANDS.filter((o) => o.slug !== b.slug).sort((x, y) => shared(y) - shared(x) || x.name.localeCompare(y.name)).slice(0, n);
}

export function brandMethodPage(b: Brand, m: Method): SeoPage {
  const prods = brandProducts(b).filter((p) => mpOk(m, p.slug)); const p = prods[0]!; const via = viaFor(m, p)!;
  const path = `/brands/${b.slug}/${m.slug}`; const f = bestFit(b, m); const x = price50(m, p, via);
  const rows = x ? rowsFor(p.type, via) : undefined;
  const gridRows = prods.map((q) => { const y = price50(m, q, viaFor(m, q)!); return [cap(q.plural), y ? money(y.perPieceAllIn) : QUOTE, y ? (y.setup > 0 ? money(y.setup) : "None") : QUOTE]; });
  const cost = x ? `${decoLine(`${b.name} ${p.plural}`, m, x)} ${ownPrice(b, p)}` : priceNote(m, via);
  return {
    path, title: pick(`${b.name} ${cap(m.short)}: Custom Orders`, `${b.name} with ${cap(m.short)}`, `${b.name} ${cap(m.short)} Orders`), h1: `${cap(m.short)} on ${b.name}`, trail: [["Home", "/"], ["Brands", "/brands"], [b.name, `/brands/${b.slug}`], [cap(m.short)]],
    description: sayWithin(`${cap(m.short)} on ${b.name} ${list(prods.slice(0, 3).map((q) => q.plural))}: ${FIT_WORD[f]} for ${b.name} fabric. ${x ? `${money(x.decoration)} a piece at 50 pieces, plus the garment.` : "Quote on request."}`, 160),
    lead: `${cap(m.short)} ${FIT_VERB[f]} ${b.name}. ${fitSentence(b, m)} ${cost}`,
    sections: [
      { h: `About ${b.name}`, p: [`${b.name} ${b.note}.${b.generic ? " Fabric varies by style, so tell us the style and we check the method against it." : ` Its garments are mostly ${list(b.fabrics.map((f2) => FABRIC_WORD[f2]))}.`}`] },
      { h: `Pick ${m.short} for`, ul: m.best }, { h: "Pick something else for", ul: m.avoid },
      { h: "Good to know", p: [disclaimer(b)] }
    ],
    prices: rows ? { rows, caption: `Our standard ${p.singular} with ${m.short}, by quantity (CAD, before tax)` } : undefined,
    grid: { caption: `${cap(m.short)} on each ${b.name} product`, head: ["Product", "All in at 50, standard garment", "Setup"], rows: gridRows },
    faqs: [
      { question: `Is ${m.short} good on ${b.name}?`, answer: `${cap(m.short)} is ${FIT_WORD[f]} for this fabric. ${m.durability}` },
      { question: `How much is ${m.short} on ${b.name} ${p.plural}?`, answer: x ? `${decoLine(`${b.name} ${p.plural}`, m, x)} ${priceNote(m, via)} ${ownPrice(b, p)}` : `There is no online price for ${m.short}. Send your artwork, the style and the quantity on the quote form, and you get a price by email.` },
      synonymQ(m)
    ],
    links: [
      { title: `${b.name} ${m.short} by product`, links: prods.map((q) => ({ href: `/brands/${b.slug}/${q.slug}/${m.slug}`, label: `${b.name} ${q.plural} with ${m.short}` })) },
      { title: `Other ways to decorate ${b.name}`, links: [{ href: `/brands/${b.slug}`, label: `Everything from ${b.name}` }, ...brandMethods(b).filter((o) => o.slug !== m.slug).map((o) => ({ href: `/brands/${b.slug}/${o.slug}`, label: `${b.name} with ${o.short}` }))] },
      { title: `${cap(m.short)} on other brands`, links: BRANDS.filter((o) => o.slug !== b.slug && brandMethods(o).includes(m)).slice(0, 12).map((o) => ({ href: `/brands/${o.slug}/${m.slug}`, label: `${o.name} with ${m.short}` })) },
      { title: "Guides", links: [{ href: `/decoration/${m.slug}`, label: `About ${m.short}` }] }
    ],
    cta: { label: `Quote ${b.name} with ${m.short}`, href: quoteHref(p, m.priced ? via : null, b) }, calc: calcOf(p, m, via, b), art: { product: p.type, method: via }, facts: 9 + (rows?.length ?? 0) + gridRows.length, price: x?.total ?? 0
  };
}

export function brandProductPage(b: Brand, p: ProductTerm): SeoPage {
  const meths = brandProductMethods(b, p.slug); const path = `/brands/${b.slug}/${p.slug}`;
  const opts = meths.map((m) => { const v = viaFor(m, p)!; return { m, v, x: price50(m, p, v) }; });
  const priced = opts.filter((o): o is typeof o & { x: Priced } => !!o.x).sort((a, c) => a.x.total - c.x.total);
  const low = priced[0]!; const rows = rowsFor(p.type, low.v);
  const gridRows = [...priced, ...opts.filter((o) => !o.x)].map(({ m, x }) => [m.name, cap(FIT_WORD[bestFit(b, m)]), x ? money(x.perPieceAllIn) : QUOTE, x ? (x.setup > 0 ? money(x.setup) : "None") : QUOTE]);
  const locs = locsFor(p.slug); const great = priced.find((o) => bestFit(b, o.m) === "great")?.m ?? low.m;
  return {
    path, title: pick(`Custom ${b.name} ${cap(p.plural)}: Prices`, `Custom ${b.name} ${cap(p.plural)}`, `${b.name} ${cap(p.plural)}: Prices`), h1: `Custom ${b.name} ${p.plural}`, trail: [["Home", "/"], ["Brands", "/brands"], [b.name, `/brands/${b.slug}`], [cap(p.plural)]],
    description: sayWithin(`Decorate ${b.name} ${p.plural} with ${list(opts.slice(0, 3).map((o) => o.m.short))}. Decoration from ${money(low.x.decoration)} a piece at 50, with the setup shown.`, 160),
    lead: `${decoLine(`${b.name} ${p.plural}`, low.m, low.x)} They also take ${list(opts.filter((o) => o.m !== low.m).map((o) => o.m.short))}. ${ownPrice(b, p)}`,
    sections: [
      { h: `${b.name} fabric`, p: [`${b.name} ${b.note}.`, b.generic ? "Fabric varies by style, so we check it against your method on the quote." : `Its ${p.plural} are mostly ${list(b.fabrics.map((f) => FABRIC_WORD[f]))}, so ${great.short} ${FIT_VERB[bestFit(b, great)]} them best.`] },
      { h: `Where to put the design`, p: [`The usual places on ${p.plural} are ${list(locs.slice(0, 5).map((l) => l.name.toLowerCase()))}. Each extra location adds its own print or stitch cost.`] },
      { h: "Good to know", p: [disclaimer(b)] }
    ],
    prices: { rows, caption: `Our standard ${p.singular} with ${low.m.short}, by quantity (CAD, before tax)` },
    grid: { caption: `Every way to decorate ${b.name} ${p.plural}`, head: ["Method", "Fit for this fabric", "All in at 50, standard garment", "Setup"], rows: gridRows },
    faqs: [
      { question: `How much do custom ${b.name} ${p.plural} cost?`, answer: `${decoLine(`${b.name} ${p.plural}`, low.m, low.x)} ${priceNote(low.m, low.v)} ${ownPrice(b, p)}` },
      { question: `What is the best way to decorate ${b.name} ${p.plural}?`, answer: `${cap(great.short)} is ${FIT_WORD[bestFit(b, great)]} for this fabric. ${fitSentence(b, great)}` }
    ],
    links: [
      { title: `${b.name} ${p.plural} by method`, links: meths.map((m) => ({ href: `${path}/${m.slug}`, label: `${b.name} ${p.plural} with ${m.short}` })) },
      { title: `More from ${b.name}`, links: [{ href: `/brands/${b.slug}`, label: `Everything from ${b.name}` }, ...brandProducts(b).filter((q) => q.slug !== p.slug).map((q) => ({ href: `/brands/${b.slug}/${q.slug}`, label: `Custom ${b.name} ${q.plural}` }))] },
      { title: `Other brands of ${p.plural}`, links: BRANDS.filter((o) => o.slug !== b.slug && o.products.includes(p.slug)).slice(0, 12).map((o) => ({ href: `/brands/${o.slug}/${p.slug}`, label: `Custom ${o.name} ${p.plural}` })) }
    ],
    cta: { label: `Quote ${b.name} ${p.plural}`, href: quoteHref(p, null, b) }, calc: { type: p.type, method: low.v, brand: b.name }, art: { product: p.type, method: low.v }, facts: 8 + rows.length + gridRows.length, price: low.x.total
  };
}

export function brandProductMethodPage(b: Brand, p: ProductTerm, m: Method): SeoPage {
  const via = viaFor(m, p)!; const path = `/brands/${b.slug}/${p.slug}/${m.slug}`; const x = price50(m, p, via); const rows = x ? rowsFor(p.type, via) : undefined;
  const f = bestFit(b, m); const spots = locsFor(p.slug).filter((l) => l.suits.includes(m.slug)).slice(0, 5);
  return {
    path, title: pick(`Custom ${b.name} ${cap(p.plural)} with ${cap(m.short)}`, `${b.name} ${cap(p.plural)} with ${cap(m.short)}`, `${b.name} ${cap(p.plural)}, ${cap(m.short)}`, `${b.name} ${cap(p.plural)} ${cap(m.short)}`, `${b.name} ${p.singular} ${m.short}`), h1: `${b.name} ${p.plural} with ${m.short}`, trail: [["Home", "/"], ["Brands", "/brands"], [b.name, `/brands/${b.slug}`], [cap(p.plural), `/brands/${b.slug}/${p.slug}`], [cap(m.short)]],
    description: sayWithin(`${b.name} ${p.plural} with ${m.short}: ${x ? `${money(x.decoration)} a piece at 50 plus the garment, ${x.setup > 0 ? `${money(x.setup)} setup` : "no setup fee"}` : "quote on request"}. ${cap(FIT_WORD[f])} for this fabric.`, 160),
    lead: `${cap(m.short)} ${FIT_VERB[f]} ${b.name} ${p.plural}. ${x ? `${decoLine("them", m, x)} ${ownPrice(b, p)}` : priceNote(m, via)}`,
    sections: [
      { h: `Where ${m.short} goes on ${p.plural}`, p: [spots.length ? `The usual places are ${list(spots.map((l) => `${l.name.toLowerCase()} (${l.typical.toLowerCase().replace(/\.$/, "")})`))}.` : `Common places on ${p.plural} are ${list(locsFor(p.slug).slice(0, 3).map((l) => `${l.name.toLowerCase()} (${l.typical.toLowerCase().replace(/\.$/, "")})`))}. We confirm which one takes ${m.short} on your quote.`] },
      ...(x ? [] : [{ h: "What to send for a price", ul: ["The quantity, and the sizes if you know them", "The garment colour", "Your artwork, as a vector file or a large PNG", "Where the design goes and how wide it is", "The date you need it"] }]),
      { h: `About ${b.name}`, p: [`${b.name} ${b.note}.`, disclaimer(b)] }
    ],
    prices: rows ? { rows, caption: `Our standard ${p.singular} with ${m.short}, by quantity (CAD, before tax)` } : undefined,
    faqs: [
      { question: `How much are ${b.name} ${p.plural} with ${m.short}?`, answer: x ? `${decoLine(`${b.name} ${p.plural}`, m, x)} ${priceNote(m, via)} ${ownPrice(b, p)}` : `There is no online price for ${m.short}. Send your artwork, the style and the quantity on the quote form, and you get a price by email.` },
      { question: `Does ${m.short} last on ${b.name} ${p.plural}?`, answer: `${m.durability} ${fitSentence(b, m)}` },
      synonymQ(m)
    ],
    links: [
      { title: "Related pages", links: [{ href: `/brands/${b.slug}/${p.slug}`, label: `All ways to decorate ${b.name} ${p.plural}` }, { href: `/brands/${b.slug}/${m.slug}`, label: `${b.name} with ${m.short}` }, { href: `/decoration/${m.slug}/${p.slug}`, label: `${cap(m.short)} on ${p.plural}` }, { href: `/brands/${b.slug}`, label: `Custom ${b.name} apparel` }] },
      { title: `Other brands: ${p.plural} with ${m.short}`, links: BRANDS.filter((o) => o.slug !== b.slug && brandProductMethods(o, p.slug).includes(m)).slice(0, 12).map((o) => ({ href: `/brands/${o.slug}/${p.slug}/${m.slug}`, label: `${o.name} ${p.plural} with ${m.short}` })) }
    ],
    cta: { label: `Quote ${b.name} ${p.plural}`, href: quoteHref(p, m.priced ? via : null, b) }, calc: calcOf(p, m, via, b), art: { product: p.type, method: via }, facts: 9 + (rows?.length ?? 0), price: x?.total ?? 0
  };
}

export function methodPage(m: Method): SeoPage {
  const path = `/decoration/${m.slug}`; const prods = m.products.map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p && viaFor(m, p) !== null);
  const tee = productBySlug("t-shirts")!; const ref = viaFor(m, tee) ? tee : prods[0]!; const via = viaFor(m, ref)!; const x = price50(m, ref, via);
  const others = METHODS.filter((o) => o.slug !== m.slug);
  return {
    path, title: fit(`${cap(m.short)} for Custom Apparel: Guide`, 49), h1: `${m.name}: what it is and when to use it`, trail: [["Home", "/"], ["Decoration", "/decoration"], [cap(m.short)]],
    description: sayWithin(`${m.name} explained: how it works, ${x ? `what it costs (${money(x.perPieceAllIn)} a piece for 50 ${ref.plural})` : "how to get a quote"}, the fabrics it suits and when to pick something else.`, 160),
    lead: `${m.how} ${x ? `50 ${ref.plural} cost ${money(x.perPieceAllIn)} a piece, garment and setup included.` : priceNote(m, via)} You may also know it as ${list(m.synonyms)}.`,
    sections: [
      { h: `Pick ${m.short} for`, ul: m.best }, { h: "Pick something else for", ul: m.avoid }
    ],
    prices: x ? { rows: rowsFor(ref.type, via), caption: `${cap(ref.plural)} with ${METHOD_LABEL[via]}, by quantity (CAD, before tax)` } : undefined,
    faqs: [synonymQ(m), { question: `How much does ${m.short} cost?`, answer: x ? `${money(x.perPieceAllIn)} a piece for 50 ${ref.plural}, garment and setup included. ${priceNote(m, via)}` : `There is no online price for ${m.short}. Send your artwork, the style and the quantity on the quote form, and you get a price by email.` }, { question: `How long does ${m.short} last?`, answer: m.durability }],
    links: [
      { title: `${cap(m.short)} by product`, links: prods.map((p) => ({ href: `${path}/${p.slug}`, label: `${cap(m.short)} on ${p.plural}` })) },
      { title: `Compare ${m.short}`, links: others.map((o) => ({ href: comparePath(...ord(m, o)), label: `${cap(m.short)} vs ${o.short}` })) },
      { title: `${cap(m.short)} on popular brands`, links: BRANDS.filter((b) => brandMethods(b).includes(m)).slice(0, 18).map((b) => ({ href: `/brands/${b.slug}/${m.slug}`, label: `${b.name} with ${m.short}` })) }
    ],
    cta: { label: `Quote ${m.short}`, href: quoteHref(ref, m.priced ? via : null) }, calc: calcOf(ref, m, via), art: { product: ref.type, method: via }, facts: 12 + (x ? QTY_BANDS.length : 0), price: x?.total ?? 0
  };
}

export function methodProductPage(m: Method, p: ProductTerm): SeoPage {
  const via = viaFor(m, p)!; const path = `/decoration/${m.slug}/${p.slug}`; const x = price50(m, p, via); const rows = x ? rowsFor(p.type, via) : undefined;
  const spots = locsFor(p.slug).filter((l) => l.suits.includes(m.slug));
  return {
    path, title: fit(`${cap(m.short)} on ${cap(p.plural)}: Cost and Tips`, 49), h1: `${m.name} on ${p.plural}`, trail: [["Home", "/"], ["Decoration", "/decoration"], [cap(m.short), `/decoration/${m.slug}`], [cap(p.plural)]],
    description: sayWithin(`${cap(m.short)} on custom ${p.plural}: ${x ? `${money(x.perPieceAllIn)} a piece at 50` : "quote on request"}, where to place the design and which blanks work best.`, 160),
    lead: `${x ? `50 ${p.plural} with ${m.short} cost ${money(x.perPieceAllIn)} a piece, garment and setup included. ${priceNote(m, via)}` : priceNote(m, via)} ${m.how}`,
    sections: [
      { h: "Where the design goes", ul: spots.length ? spots.map((l) => `${l.name}: ${l.typical.charAt(0).toLowerCase()}${l.typical.slice(1)}`) : locsFor(p.slug).slice(0, 3).map((l) => `${l.name}: ${l.typical.charAt(0).toLowerCase()}${l.typical.slice(1)}`) },
      { h: "What you pay for", p: [x ? `The ${p.singular} is ${money(x.garment)} and the decoration is ${money(x.decoration)} a piece at 50 pieces${setupWords(x)}.` : `${m.setup} A person prices ${m.short} on ${p.plural} from your artwork, the garment and the quantity, so send those on the quote form.`] },
      { h: `Pick ${m.short} for`, ul: m.best }, { h: "Pick something else for", ul: m.avoid }
    ],
    prices: rows ? { rows, caption: `${cap(p.plural)} with ${m.short}, by quantity (CAD, before tax)` } : undefined,
    faqs: [{ question: `How much is ${m.short} on ${p.plural}?`, answer: x ? `${money(x.total)} before tax for 50 pieces. ${x.setup > 0 ? `That includes ${money(x.setup)} setup.` : "There is no setup fee."} ${priceNote(m, via)}` : `There is no online price for ${m.short}. Send your artwork, the style and the quantity on the quote form, and you get a price by email.` }, synonymQ(m)],
    links: [
      { title: "Popular brands", links: BRANDS.filter((b) => brandProductMethods(b, p.slug).includes(m)).slice(0, 18).map((b) => ({ href: `/brands/${b.slug}/${p.slug}/${m.slug}`, label: `${b.name} ${p.plural} with ${m.short}` })) },
      { title: "More", links: [{ href: path.replace(`/${p.slug}`, ""), label: `About ${m.short}` }, { href: `/custom/${p.slug}`, label: `Custom ${p.plural}` }, ...m.products.filter((s) => s !== p.slug && mpOk(m, s)).map((s) => ({ href: `/decoration/${m.slug}/${s}`, label: `${cap(m.short)} on ${productBySlug(s)!.plural}` }))] }
    ],
    cta: { label: `Quote ${p.plural} with ${m.short}`, href: quoteHref(p, m.priced ? via : null) }, calc: calcOf(p, m, via), art: { product: p.type, method: via }, facts: 8 + (rows?.length ?? 0), price: x?.total ?? 0
  };
}

const bestMethodFor = (l: Location, p: ProductTerm) => { const m = METHODS.find((mm) => l.suits.includes(mm.slug) && mm.priced && viaFor(mm, p)); return m ? { m, v: viaFor(m, p)! } : null; };

export function locationPage(l: Location): SeoPage {
  const path = `/placement/${l.slug}`; const prods = l.products.map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p);
  const p0 = prods[0]!; const bm = bestMethodFor(l, p0)!;
  const one = priceLoc(p0.type, bm.v, 50, [l.key], l.size); const two = priceLoc(p0.type, bm.v, 50, [l.key, l.key === "back" ? "front" : "back"], l.size);
  return {
    path, title: fit(`${l.name} Print and Embroidery Placement`, 49), h1: `${l.name} placement for custom apparel`, trail: [["Home", "/"], ["Placement", "/placement"], [l.name]],
    description: sayWithin(`${l.name} placement: where it goes, typical size (${l.typical.replace(/\.$/, "").toLowerCase()}), best methods and cost. ${money(one.perPieceAllIn)} a piece for 50 ${p0.plural}.`, 160),
    lead: `${l.where} ${l.typical} 50 ${p0.plural} with ${METHOD_LABEL[bm.v]} there cost ${money(one.perPieceAllIn)} a piece, garment and setup included.`,
    sections: [
      { h: "Design tip", p: [l.tip, `You may also see this place called ${list(l.synonyms)}.`] },
      { h: "Which methods suit it", ul: l.suits.map((s) => { const mm = methodBySlug(s)!; return `${mm.name}: ${low1(mm.best[0]!)}.`; }) },
      { h: l.hat ? "Adding a second place on the hat" : "Adding a second place", p: [`Each place adds its own decoration and setup. For 50 ${p0.plural} with ${METHOD_LABEL[bm.v]}, a second place takes a piece from ${money(one.perPieceAllIn)} to ${money(two.perPieceAllIn)}.`] }
    ],
    prices: { rows: rowsFor(p0.type, bm.v, [l.key], l.size), caption: `${cap(p0.plural)} with ${METHOD_LABEL[bm.v]}, ${l.name.toLowerCase()}, by quantity (CAD, before tax)` },
    faqs: [
      { question: `How big can a ${l.name.toLowerCase()} design be?`, answer: l.typical },
      { question: `What is the best method for a ${l.name.toLowerCase()} design?`, answer: `${cap(l.suits.map((s) => methodBySlug(s)!.short)[0]!)} is the usual choice. Others that work: ${list(l.suits.slice(1).map((s) => methodBySlug(s)!.short))}.` },
      { question: `Is ${l.name.toLowerCase()} the same as ${l.synonyms[0]}?`, answer: `Yes. ${cap(list(l.synonyms))} describe the same area.` }
    ],
    links: [
      { title: `${l.name} by product`, links: prods.map((p) => ({ href: `${path}/${p.slug}`, label: `${l.name} on ${p.plural}` })) },
      { title: "Compare with another location", links: LOCATIONS.filter((o) => o.slug !== l.slug && o.hat === l.hat).map((o) => ({ href: comparePath(...ord(l, o)), label: `${l.name} vs ${o.name.toLowerCase()}` })) },
      { title: "Methods for this location", links: l.suits.map((s) => ({ href: `/decoration/${s}`, label: `About ${methodBySlug(s)!.short}` })) }
    ],
    cta: { label: "Get a quote", href: quoteHref(p0, bm.v) }, calc: { type: p0.type, method: bm.v, size: l.size }, art: { product: p0.type, placement: l.slug, method: bm.v }, facts: 12 + QTY_BANDS.length, price: one.total
  };
}

export function locationProductPage(l: Location, p: ProductTerm): SeoPage {
  const path = `/placement/${l.slug}/${p.slug}`; const bm = bestMethodFor(l, p) ?? { m: METHODS.find((mm) => l.suits.includes(mm.slug) && viaFor(mm, p))!, v: viaFor(METHODS.find((mm) => l.suits.includes(mm.slug) && viaFor(mm, p))!, p)! };
  const x = priceLoc(p.type, bm.v, 50, [l.key], l.size); const rows = rowsFor(p.type, bm.v, [l.key], l.size);
  const ms = METHODS.filter((mm) => locOk(l, p.slug, mm.slug) && viaFor(mm, p));
  return {
    path, title: fit(`${l.name} on ${cap(p.plural)}: Size and Cost`, 49), h1: `${l.name} print or embroidery on ${p.plural}`, trail: [["Home", "/"], ["Placement", "/placement"], [l.name, `/placement/${l.slug}`], [cap(p.plural)]],
    description: sayWithin(`${l.name} on custom ${p.plural}: ${l.typical.replace(/\.$/, "").toLowerCase()}. ${money(x.perPieceAllIn)} a piece at 50 with ${METHOD_LABEL[bm.v]}.`, 160),
    lead: `${l.where} ${l.typical} 50 ${p.plural} with ${METHOD_LABEL[bm.v]} there cost ${money(x.perPieceAllIn)} a piece, garment and setup included.`,
    sections: [{ h: "Design tip", p: [l.tip] }, { h: "Adding another place", p: [`On ${p.plural} this counts as one place. A second place adds its own decoration and setup: for 50 ${p.plural} with ${METHOD_LABEL[bm.v]} it takes a piece from ${money(x.perPieceAllIn)} to ${money(priceLoc(p.type, bm.v, 50, [l.key, l.key === "back" ? "front" : "back"], l.size).perPieceAllIn)}.`] }, { h: `Methods that suit ${p.plural} here`, ul: ms.map((mm) => `${mm.name}: ${low1(mm.best[0]!)}.`) }],
    prices: { rows, caption: `${cap(p.plural)} with ${METHOD_LABEL[bm.v]}, ${l.name.toLowerCase()}, by quantity (CAD, before tax)` },
    faqs: [{ question: `How much is a ${l.name.toLowerCase()} design on ${p.plural}?`, answer: `${money(x.total)} before tax at 50 pieces with ${METHOD_LABEL[bm.v]}, ${money(x.perPieceAllIn)} a piece all in.` }, { question: `Where exactly does the ${l.name.toLowerCase()} go?`, answer: l.where }],
    links: [{ title: "Related", links: [{ href: `/placement/${l.slug}`, label: `${l.name} placement guide` }, { href: `/custom/${p.slug}`, label: `Custom ${p.plural}` }, ...locsFor(p.slug).filter((o) => o.slug !== l.slug).map((o) => ({ href: `/placement/${o.slug}/${p.slug}`, label: `${o.name} on ${p.plural}` }))] }],
    cta: { label: "Get a quote", href: quoteHref(p, bm.v) }, calc: { type: p.type, method: bm.v, size: l.size }, art: { product: p.type, placement: l.slug, method: bm.v }, facts: 8 + rows.length, price: x.total
  };
}

// ---- comparisons ---------------------------------------------------------------------------------------------
export function comparePath(a: Method | Location, b: Method | Location): string { return `/compare/${a.slug}-vs-${b.slug}`; }
export const METHOD_PAIRS = METHODS.flatMap((a, i) => METHODS.slice(i + 1).map((b) => [a, b] as const));
export const LOCATION_PAIRS = LOCATIONS.flatMap((a, i) => LOCATIONS.slice(i + 1).filter((b) => !!b.hat === !!a.hat).map((b) => [a, b] as const));

export function methodComparePage(a: Method, b: Method): SeoPage {
  const tee = productBySlug("t-shirts")!; const hoodie = productBySlug("hoodies")!;
  const va = viaFor(a, tee)!, vb = viaFor(b, tee)!; const xa = price50(a, tee, va), xb = price50(b, tee, vb);
  const path = comparePath(a, b); const cell = (x: Priced | null) => (x ? `${money(x.perPieceAllIn)} a piece` : QUOTE);
  const hood = (m: Method) => { const v = viaFor(m, hoodie); const y = v ? price50(m, hoodie, v) : null; return v ? cell(y) : "Not offered on hoodies"; };
  const win = !xa || !xb ? `${cap(!xa ? a.short : b.short)} is quote on request, so only ${!xa ? b.short : a.short} has an online price.` : xa.total === xb.total ? "They cost the same online." : `${xa.total < xb.total ? cap(a.short) : cap(b.short)} costs ${money(Math.abs(xa.perPieceAllIn - xb.perPieceAllIn))} less a piece on 50 T-shirts, for ${ASSUME[xa.total < xb.total ? va : vb]} against ${ASSUME[xa.total < xb.total ? vb : va]}.`;
  return {
    path, title: fit(`${cap(a.short)} vs ${cap(b.short)}: Which to Choose`, 49), h1: `${a.name} vs ${b.name}`, trail: [["Home", "/"], ["Compare", "/compare"], [`${cap(a.short)} vs ${b.short}`]],
    description: sayWithin(`${cap(a.short)} vs ${b.short} compared on feel, durability, colours, setup and cost, with prices where we list them and advice on which to pick.`, 160),
    lead: `Pick ${a.short} for ${low1(a.best[0]!)}. Pick ${b.short} for ${low1(b.best[0]!)}. ${win}`,
    sections: [
      { h: `Pick ${a.short} for`, ul: a.best }, { h: `Pick ${b.short} for`, ul: b.best },
      { h: `How ${a.short} works`, p: [a.how] }, { h: `How ${b.short} works`, p: [b.how] },
      { h: "What each does badly", ul: [`${a.name}: ${low1(a.avoid[0]!)}.`, `${b.name}: ${low1(b.avoid[0]!)}.`] }
    ],
    grid: { caption: `${cap(a.short)} vs ${b.short}`, head: ["", a.name, b.name], rows: [["Feel", a.feel, b.feel], ["Durability", a.durability, b.durability], ["Colours", a.colours, b.colours], ["Setup", a.setup, b.setup], ["Minimum", a.minimum, b.minimum], ["Cotton", cap(FIT_WORDS[a.fit.cotton]), cap(FIT_WORDS[b.fit.cotton])], ["Polyester", cap(FIT_WORDS[a.fit.poly]), cap(FIT_WORDS[b.fit.poly])], ["50 T-shirts, all in", cell(xa), cell(xb)], ["50 hoodies, all in", hood(a), hood(b)]] },
    faqs: [
      { question: `Is ${a.short} better than ${b.short}?`, answer: `It depends on the artwork and the fabric. ${cap(a.short)} suits ${low1(a.best[0]!)}. ${cap(b.short)} suits ${low1(b.best[0]!)}.` },
      { question: `Which is cheaper, ${a.short} or ${b.short}?`, answer: `${win} The order changes with the design and the quantity, so try both in the calculator on this page.` }
    ],
    links: [{ title: "Keep comparing", links: [{ href: `/decoration/${a.slug}`, label: `About ${a.short}` }, { href: `/decoration/${b.slug}`, label: `About ${b.short}` }, ...METHODS.filter((o) => o.slug !== a.slug && o.slug !== b.slug).slice(0, 6).map((o) => ({ href: comparePath(...ord(a, o)), label: `${cap(a.short)} vs ${o.short}` }))] }],
    cta: { label: "Get a quote", href: "/quote" }, calc: xa || xb ? { type: "t-shirt", method: xa ? va : vb } : undefined, art: { product: "t-shirt", method: va }, facts: 14, price: Math.min(xa?.total ?? Infinity, xb?.total ?? Infinity) === Infinity ? 0 : Math.min(xa?.total ?? Infinity, xb?.total ?? Infinity)
  };
}
const ord = <T extends Method | Location>(a: T, b: T): [T, T] => { const arr = (a as Method).priced !== undefined ? (METHODS as unknown as T[]) : (LOCATIONS as unknown as T[]); return arr.indexOf(a) < arr.indexOf(b) ? [a, b] : [b, a]; };

export function locationComparePage(a: Location, b: Location): SeoPage {
  const prods = a.products.filter((s) => b.products.includes(s)).map((s) => productBySlug(s)).filter((p): p is ProductTerm => !!p); const p = prods[0] ?? productBySlug(a.products[0]!)!;
  const m = METHODS.find((mm) => mm.priced && a.suits.includes(mm.slug) && viaFor(mm, p))!; const v = viaFor(m, p)!;
  const xa = priceLoc(p.type, v, 50, [a.key], a.size), xb = priceLoc(p.type, v, 50, [b.key], b.size); const SZ = ["small", "medium", "large"] as const;
  // the checkout takes one print size for an item, so both places are priced at the larger of the two
  const both = priceLoc(p.type, v, 50, [a.key, b.key], SZ[Math.max(SZ.indexOf(a.size), SZ.indexOf(b.size))]!);
  const path = comparePath(a, b); const shared = a.suits.filter((s) => b.suits.includes(s));
  return {
    path, title: fit(`${a.name} vs ${b.name}: Placement Guide`, 49), h1: `${a.name} vs ${b.name.toLowerCase()}`, trail: [["Home", "/"], ["Compare", "/compare"], [`${a.name} vs ${b.name.toLowerCase()}`]],
    description: sayWithin(`${a.name} vs ${b.name.toLowerCase()}: size, position, best methods and price. Both together cost ${money(both.perPieceAllIn)} a piece for 50 ${p.plural}.`, 160),
    lead: `On 50 ${p.plural} with ${METHOD_LABEL[v]}, ${a.name.toLowerCase()} costs ${money(xa.perPieceAllIn)} a piece, ${b.name.toLowerCase()} ${money(xb.perPieceAllIn)}, and both together ${money(both.perPieceAllIn)}.`,
    sections: [{ h: `${a.name}: where and how`, p: [a.where, a.tip] }, { h: `${b.name}: where and how`, p: [b.where, b.tip] }, { h: "Using both", p: [shared.length ? `Methods that suit both: ${list(shared.map((s) => methodBySlug(s)!.short))}.` : `They suit different methods, so a design using both may combine two decoration processes.`] }],
    grid: { caption: `${a.name} vs ${b.name.toLowerCase()}`, head: ["", a.name, b.name], rows: [["Typical size", a.typical, b.typical], ["Best methods", a.suits.map((s) => methodBySlug(s)!.short).join(", "), b.suits.map((s) => methodBySlug(s)!.short).join(", ")], ["Works on", list(a.products.map((x) => productBySlug(x)!.plural)), list(b.products.map((x) => productBySlug(x)!.plural))], [`50 ${p.plural}, all in`, money(xa.perPieceAllIn), money(xb.perPieceAllIn)]] },
    faqs: [{ question: `Should I print ${a.name.toLowerCase()} or ${b.name.toLowerCase()}?`, answer: `${a.name}: ${a.tip} ${b.name}: ${b.tip}` }, { question: `Can I use both?`, answer: `Yes. Both together cost ${money(both.perPieceAllIn)} a piece all in for 50 ${p.plural} with ${METHOD_LABEL[v]}, because each location adds its own cost.` }],
    links: [{ title: "Placement guides", links: [{ href: `/placement/${a.slug}`, label: `${a.name} placement` }, { href: `/placement/${b.slug}`, label: `${b.name} placement` }] }],
    cta: { label: "Get a quote", href: quoteHref(p, v) }, calc: { type: p.type, method: v, size: a.size }, art: { product: p.type, placement: a.slug, method: v }, facts: 12, price: both.total
  };
}

// ---- resolution and listing ----------------------------------------------------------------------------------
const bSlug = (s: string) => brandBySlug(s);
export function resolveBrand(a: string[]): SeoPage | null {
  const b = bSlug(a[0] ?? ""); if (!b) return null;
  if (a.length === 1) return brandPage(b);
  const m = methodBySlug(a[1]!), p = productBySlug(a[1]!);
  if (a.length === 2) {
    if (m && brandMethods(b).includes(m)) return brandMethodPage(b, m);
    return p && b.products.includes(p.slug) ? brandProductPage(b, p) : null;
  }
  const m2 = methodBySlug(a[2] ?? "");
  return a.length === 3 && p && m2 && brandProductMethods(b, p.slug).includes(m2) ? brandProductMethodPage(b, p, m2) : null;
}
export function resolveDecoration(a: string[]): SeoPage | null {
  const m = methodBySlug(a[0] ?? ""); if (!m) return null; if (a.length === 1) return methodPage(m);
  const p = productBySlug(a[1] ?? ""); return a.length === 2 && p && mpOk(m, p.slug) ? methodProductPage(m, p) : null;
}
export function resolvePlacement(a: string[]): SeoPage | null {
  const l = locationBySlug(a[0] ?? ""); if (!l) return null; if (a.length === 1) return locationPage(l);
  const p = productBySlug(a[1] ?? ""); return a.length === 2 && p && l.products.includes(p.slug) && METHODS.some((mm) => l.suits.includes(mm.slug) && viaFor(mm, p)) ? locationProductPage(l, p) : null;
}
export function resolveCompare(slug: string): SeoPage | null {
  const mp = METHOD_PAIRS.find(([x, y]) => `${x.slug}-vs-${y.slug}` === slug); if (mp) return methodComparePage(...mp);
  const lp = LOCATION_PAIRS.find(([x, y]) => `${x.slug}-vs-${y.slug}` === slug); return lp ? locationComparePage(...lp) : null;
}

/** Every path of the families, in a stable order; the sitemap, the hubs and the tests all read this. */
export function familyPaths(): string[] {
  const out: string[] = [];
  for (const b of BRANDS) {
    out.push(`/brands/${b.slug}`);
    for (const m of brandMethods(b)) out.push(`/brands/${b.slug}/${m.slug}`);
    for (const p of brandProducts(b)) { out.push(`/brands/${b.slug}/${p.slug}`); for (const m of brandProductMethods(b, p.slug)) out.push(`/brands/${b.slug}/${p.slug}/${m.slug}`); }
  }
  for (const m of METHODS) { out.push(`/decoration/${m.slug}`); for (const s of m.products) if (mpOk(m, s)) out.push(`/decoration/${m.slug}/${s}`); }
  for (const l of LOCATIONS) { out.push(`/placement/${l.slug}`); for (const s of l.products) { const p = productBySlug(s); if (p && METHODS.some((mm) => l.suits.includes(mm.slug) && viaFor(mm, p))) out.push(`/placement/${l.slug}/${s}`); } }
  for (const [a, b] of METHOD_PAIRS) out.push(comparePath(a, b));
  for (const [a, b] of LOCATION_PAIRS) out.push(comparePath(a, b));
  return out;
}
export function resolvePath(path: string): SeoPage | null {
  const [fam, ...rest] = path.replace(/^\//, "").split("/");
  return fam === "brands" ? resolveBrand(rest) : fam === "decoration" ? resolveDecoration(rest) : fam === "placement" ? resolvePlacement(rest) : fam === "compare" && rest.length === 1 ? resolveCompare(rest[0]!) : null;
}
export { PRODUCT_TYPES, LOCATIONS, METHODS, BRANDS };
