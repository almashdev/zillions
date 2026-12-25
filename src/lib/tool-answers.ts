// What each tool answers, in the words a person reads: one source for the site's own tools (src/features/tools,
// src/features/home) and the phone app's (GET and POST /api/m/v1/shop/tool). Figures come from the price options and the
// method picker, so no caller works out a price or a sentence of its own.
import { inkOn } from "@/lib/editor/sides";
import { ARTS, GARMENTS, pickMethod, type Art, type Garment } from "@/lib/method-picker";
import { clampQty, compareMethods, defaultSpec, deliveryDays, FULL_COLOUR, methodsOf, nextBreak, shippingFor, SIZE_TEXT, type DesignSize, type Spec } from "@/lib/price-options";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { bigSizeExtra, DESIGN_START, priceLine, startSize } from "@/lib/pricing/line";
import { METHOD_LABEL, METHOD_SLUG, PRODUCT_TYPES } from "@/lib/site-seo";
import type { PrintMethod, ProductType, SpeedTier } from "@/types/database";

const fmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" });
export const dollars = (n: number) => fmt.format(n);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (n: number) => n.toLocaleString("en-CA");

// ---- the price calculator
export const PRICE_FORM = {
  quick: [12, 24, 50, 100, 250, 500],
  products: PRODUCT_TYPES.map((p) => ({ value: p.type, label: cap(p.plural), dark: p.methods.includes("dtg") })),
  colours: [...[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) })), { value: FULL_COLOUR, label: "7 or more, or a photo" }],
  sizes: (["small", "medium", "large"] as const).map((k) => ({ value: k, label: SIZE_TEXT[k] })),
  places: [1, 2, 3].map((n) => ({ value: n, label: String(n) })),
  speeds: (["economy", "standard", "rush"] as const).map((k) => ({ value: k, label: cap(k) }))
} satisfies Record<string, unknown>;
export interface PriceStart { type?: string; method?: PrintMethod; quantity?: number; size?: DesignSize }
export const priceStart = ({ type = "t-shirt", method = "screen_print", quantity = 50, size }: PriceStart): Spec => ({ ...defaultSpec(type, method, quantity), ...(size ? { size } : {}) });

/** The price of one order with the chosen method (the cheapest one when that method cannot make the design), and the same design with every other method. */
export function priceAnswer(spec: Spec, chosen: PrintMethod, brand?: string) {
  const all = compareMethods(spec), cur = all.find((r) => r.method === chosen) ?? all[0]!, top = Math.max(...all.map((r) => r.each));
  const p = PRODUCT_TYPES.find((x) => x.type === spec.type)!, next = nextBreak(spec, cur.method), [d0, d1] = deliveryDays(spec.speed), ship = shippingFor(cur.total);
  return {
    method: cur.method, each: dollars(cur.each), total: dollars(cur.total), what: `${count(spec.quantity)} ${spec.quantity === 1 ? p.singular : p.plural} with ${METHOD_LABEL[cur.method]}`,
    setup: cur.setup > 0 ? `, with ${dollars(cur.setup)} setup included` : ", no setup fee",
    delivery: `Delivery in ${d0} to ${d1} business days. ${ship ? `Shipping in Canada is ${dollars(ship)}.` : "Ships free in Canada."}${/^(hat-|tote-bag$|promo$)/.test(spec.type) ? "" : ` 2XL and larger add ${dollars(bigSizeExtra())} a piece.`}`,
    rows: all.map((r, i) => ({ method: r.method, label: cap(METHOD_LABEL[r.method]!), each: dollars(r.each), pct: Math.max(4, Math.round((100 * r.each) / top)), lowest: i === 0 && all.length > 1 })),
    left_out: methodsOf(spec.type).includes("screen_print") && spec.colours > 6 ? "Screen printing goes up to 6 ink colours, so it is left out." : null,
    next: next ? `Order ${count(next.quantity)} and a piece costs ${dollars(next.each)}, ${dollars(cur.each - next.each)} less.` : null,
    design: `/catalog?type=${spec.type}`,
    quote: `/quote?${new URLSearchParams({ product: spec.type, method: cur.method, qty: String(spec.quantity), ...(cur.method === "screen_print" ? { colours: String(spec.colours) } : {}), ...(brand ? { style: `${brand} ${p.singular}` } : {}) })}`
  };
}
const oneOf = <T,>(v: unknown, list: readonly T[], other: T): T => (list.includes(v as T) ? (v as T) : other);
const METHODS: PrintMethod[] = ["screen_print", "embroidery", "dtf", "dtg"];
/** A spec from outside (the app): every choice one the calculator offers, anything else its opening choice. */
export function readSpec(b: Record<string, unknown>): { spec: Spec; method: PrintMethod; brand?: string } {
  const type = oneOf(b.type, PRODUCT_TYPES.map((p) => p.type as string), "t-shirt"), method = oneOf(b.method, METHODS, "screen_print"), start = priceStart({ type, method });
  return { method, brand: typeof b.brand === "string" && b.brand ? b.brand.replace(/[<>]/g, "").trim().slice(0, 40) : undefined,
    spec: { type, quantity: b.quantity === undefined ? start.quantity : clampQty(Number(b.quantity)), colours: oneOf(b.colours, PRICE_FORM.colours.map((c) => c.value), start.colours), size: oneOf(b.size, ["small", "medium", "large"] as const, start.size),
      places: oneOf(b.places, [1, 2, 3] as const, start.places), dark: b.dark === true, speed: oneOf<SpeedTier>(b.speed, ["economy", "standard", "rush"], start.speed) } };
}

// ---- the method picker
export const PICK_FORM = { quick: [6, 12, 50, 100, 250], garments: GARMENTS.map(({ key, label, note }) => ({ value: key, label, hint: note })), arts: ARTS.map(({ key, label, note }) => ({ value: key, label, hint: note })) };
export function pickAnswer(garment: Garment, art: Art, quantity: number) {
  const n = clampQty(quantity), r = pickMethod(garment, art, n), item = GARMENTS.find((x) => x.key === garment)!;
  return { method: cap(METHOD_LABEL[r.method]!), why: r.why, each: dollars(r.price.each), line: `a piece for ${count(n)} ${item.plural}, ${dollars(r.price.total)} in total before tax.`,
    other: r.other ? `Also fits: ${METHOD_LABEL[r.other.price.method]} at ${dollars(r.other.price.each)} a piece. ${r.other.note}` : null,
    quote: `/quote?product=${item.type}&method=${r.method}&qty=${n}`, about: { label: `About ${METHOD_LABEL[r.method]}`, href: `/services/${METHOD_SLUG[r.method]}` } };
}
export const readPick = (b: Record<string, unknown>) => pickAnswer(oneOf(b.garment, GARMENTS.map((g) => g.key), "cotton"), oneOf(b.art, ARTS.map((a) => a.key), "flat"), b.quantity === undefined ? 50 : Number(b.quantity));

// ---- the home page's live price
export interface HomeProduct { slug: string; type: ProductType; methods: PrintMethod[]; colours: Array<{ color: string; color_hex: string }> }
const SHORT: Record<string, string> = { "t-shirt": "T-shirt", hoodie: "Hoodie", crewneck: "Crewneck", "hat-snapback": "Hat", "tote-bag": "Tote bag" };
export const LIVE_QUICK = [12, 24, 50, 100, 250];
/** The products of the home page, each with the short name its button carries. */
export const liveProducts = (all: HomeProduct[]) => all.filter((p) => SHORT[p.type]).map((p) => ({ ...p, short: SHORT[p.type]! }));
/** The method a product is usually made with: the first one the site recommends for it that this product offers. */
const usual = (p: HomeProduct): PrintMethod => PRODUCT_TYPES.find((x) => x.type === p.type)?.methods.find((m) => p.methods.includes(m)) ?? p.methods[0] ?? "screen_print";
const named = (type: string, n: number) => { const p = PRODUCT_TYPES.find((x) => x.type === type); return (n === 1 ? p?.singular : p?.plural) ?? "pieces"; };
/** The colour a product opens in: the one already chosen when it comes in it, else red, else its first. */
export const liveColour = (p: HomeProduct | undefined, was = "") => (p?.colours.find((c) => c.color === was) ?? p?.colours.find((c) => /^(bright |classic )?red$/i.test(c.color)) ?? p?.colours[0])?.color ?? "";
/** The price of a product in a colour and a quantity, exactly as the designer opens on it. */
export function liveAnswer(p: HomeProduct, colour: string, qty: number, markup = 0, money: (n: number) => string = dollars) {
  const method = usual(p), hex = p.colours.find((c) => c.color === colour)?.color_hex ?? "#FFFFFF", [d0, d1] = getExpectedDeliveryRange(DESIGN_START.speedTier);
  const at = (q: number) => priceLine({ product_type: p.type, variants: p.colours.map((c) => ({ ...c, sizes: [], images: [] })) }, { ...DESIGN_START, printSize: startSize(method), color: colour, sizes: { M: q }, printMethod: method, locations: ["front"] }, markup).lineTotalCents / 100;
  const each = (q: number) => at(q) / q, more = LIVE_QUICK.find((q) => q > qty && each(q) < each(qty));
  return { type: p.type, hex, ink: inkOn(hex, "#FFFFFF"), stitched: method === "embroidery", name: `${colour} ${named(p.type, 1)}`, each: money(each(qty)), total: money(at(qty)),
    line: `for ${count(qty)} ${named(p.type, qty)} with ${method === "embroidery" ? "an embroidered logo" : `a one-colour logo, ${METHOD_LABEL[method]}`}. Setup included, before tax.${more ? ` At ${count(more)}, ${money(each(more))} each.` : ""}`,
    delivery: `At your door in ${d0} to ${d1} business days. Faster speeds are in the designer.`,
    button: `Design this ${SHORT[p.type]!.toLowerCase().replace("t-shirt", "T-shirt")}`, href: `/product/${p.slug}?${new URLSearchParams({ color: colour, qty: String(qty), method })}` };
}
