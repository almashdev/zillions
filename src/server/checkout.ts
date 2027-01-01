import 'server-only';
import { cardProvider, type CardProvider } from '@almash/kit/payments';
import { call } from './db';
import { env } from './env';
import { str } from './http';
import { airwallexOnly } from './airwallex';
import { siteData } from './settings';
import { isOwnKey } from './storage';
import { expectedWindow, priceLine, type LineInput } from '@/lib/pricing/line';
import { setupDone, setupPlaces } from '@/lib/pricing/setup';
import { newArtwork, type SideFiles } from '@/lib/editor/sides';
import type { Order, PrintLocation, PrintMethod, Product, SpeedTier } from '@/types/database';

// Checkout prices every line on the server from the pricing engine. Nothing the browser says about money is used: the
// browser sends what was chosen (product, colour, sizes, method, locations, specs), the server computes the price, and
// the database checks the sums and adds shipping and tax (app.order_create).
const METHODS: readonly PrintMethod[] = ['screen_print', 'embroidery', 'dtf', 'dtg'];
const LOCATIONS: readonly PrintLocation[] = ['front', 'back', 'left_chest', 'right_chest', 'left_sleeve', 'right_sleeve', 'hood', 'under_brim'];
const SPEEDS: readonly SpeedTier[] = ['economy', 'standard', 'rush'];
const SIZES = ['small', 'medium', 'large', 'custom'] as const;

export class CartProblem extends Error {}
type Raw = Record<string, unknown>;
const int = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);

/** The cart keeps a file's address (/files/<key>); only keys this server made are accepted. */
const keyOf = (v: unknown): string | null => { const k = typeof v === 'string' && v.startsWith('/files/') ? v.slice(7) : null; return isOwnKey(k) ? k : null; };

function readSides(v: unknown): SideFiles[] {
  if (!Array.isArray(v)) return [];
  const out = new Map<PrintLocation, SideFiles>();
  for (const x of v.slice(0, LOCATIONS.length) as Raw[]) {
    if (!x || !LOCATIONS.includes(x.location as PrintLocation)) continue;
    const files = (Array.isArray(x.files) ? x.files : []).slice(0, 30).map(keyOf).filter((k): k is string => !!k), render = keyOf(x.render);
    if (files.length || render) out.set(x.location as PrintLocation, { location: x.location as PrintLocation, files: [...new Set(files)], render });
  }
  return [...out.values()];
}
export interface CartLine extends LineInput { productId: string; designKey: string | null; renderKey: string | null; sides: SideFiles[] }

export function readCartLine(raw: unknown): CartLine {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Raw;
  const specs = (r.specs && typeof r.specs === 'object' ? r.specs : {}) as Raw;
  const sizes: Record<string, number> = {};
  for (const [k, v] of Object.entries((r.sizeBreakdown && typeof r.sizeBreakdown === 'object' ? r.sizeBreakdown : {}) as Raw)) {
    if (/^[A-Za-z0-9 /-]{1,12}$/.test(k) && typeof v === 'number' && Number.isInteger(v) && v > 0 && v <= 10000) sizes[k] = v;
  }
  const sides = readSides(r.sides);
  // a side that carries artwork is printed, so it is priced, whatever the browser listed
  const locations = [...new Set([...(Array.isArray(r.locations) ? r.locations.filter((l): l is PrintLocation => LOCATIONS.includes(l as PrintLocation)) : []), ...sides.map((s) => s.location)])];
  if (typeof r.productId !== 'string' || !/^[0-9a-f-]{36}$/.test(r.productId)) throw new CartProblem('A product in your cart is no longer available.');
  if (!METHODS.includes(r.printMethod as PrintMethod)) throw new CartProblem('Choose a print method for every item.');
  if (locations.length === 0) throw new CartProblem('Choose at least one print location for every item.');
  if (Object.keys(sizes).length === 0) throw new CartProblem('Enter a quantity for every item.');
  return {
    productId: r.productId, color: typeof r.color === 'string' ? r.color.slice(0, 60) : '', sizes, printMethod: r.printMethod as PrintMethod, locations,
    printSize: SIZES.includes(specs.print_size as (typeof SIZES)[number]) ? (specs.print_size as (typeof SIZES)[number]) : 'medium',
    colorCount: int(specs.color_count, 1, 12), stitchCount: int(specs.stitch_count, 1000, 100000), threadColors: int(specs.thread_colors, 1, 15),
    speedTier: SPEEDS.includes(r.speedTier as SpeedTier) ? (r.speedTier as SpeedTier) : 'standard',
    designKey: keyOf(r.designFileUrl) ?? sides.find((s) => s.files.length)?.files[0] ?? null, renderKey: keyOf(r.canvasRenderUrl) ?? sides.find((s) => s.render)?.render ?? null, sides
  };
}

/** A cart that is looked at keeps its files. Ones that were let go, because nobody opened the cart for 60 days, are said here: an order without its design cannot be printed. */
async function keepFiles(lines: CartLine[], nameOf: (l: CartLine) => string): Promise<void> {
  const of = (l: CartLine) => [l.designKey, l.renderKey, ...l.sides.flatMap((s) => [...s.files, s.render])].filter((k): k is string => !!k);
  const keys = [...new Set(lines.flatMap(of))];
  const gone = keys.length ? await call<string[]>('files_in_cart', keys) : [];
  const line = gone.length ? lines.find((l) => of(l).some((k) => gone.includes(k))) : undefined;
  if (line) throw new CartProblem(`The design on ${nameOf(line)} was not opened for 60 days, so we no longer have its files. Remove it and add your design again.`);
}

/** offered: the sizes each line can be ordered in, for the cart page. hexes: the colour of each line's picture. */
export interface PricedCart { items: Array<Record<string, unknown>>; subtotalCents: number; speedTier: SpeedTier; offered: string[][]; hexes: Array<string | null> }

export async function priceCart(rawItems: unknown, markupPct = 0): Promise<PricedCart> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) throw new CartProblem('Your cart is empty.');
  if (rawItems.length > 50) throw new CartProblem('A cart holds up to 50 items. Ask for a quote for larger orders.');
  await siteData();   // loads the price tables from settings into the engine
  const lines = rawItems.map(readCartLine);
  const products = new Map<string, Product>();
  await Promise.all([...new Set(lines.map((l) => l.productId))].map(async (id) => {
    const r = await call<{ product: Product } | null>('product_get', id);
    if (r) products.set(id, r.product);
  }));
  await keepFiles(lines, (l) => products.get(l.productId)?.name ?? 'an item');
  const variantOf = (l: CartLine) => { const v = products.get(l.productId)?.variants; return v?.find((x) => x.color === l.color) ?? v?.[0]; };
  const hexOf = (l: CartLine) => variantOf(l)?.color_hex ?? null;
  // a stitch file made for a paid order before, or for a line above, is not paid for again
  const stitch = lines.filter((l) => l.printMethod === 'embroidery').flatMap(setupPlaces);
  const before = stitch.length ? await call<number[]>('stitched_before', stitch) : [];
  const done = setupDone(lines, stitch.filter((_, n) => before.includes(n)));
  let subtotalCents = 0;
  const order: SpeedTier[] = ['economy', 'standard', 'rush'];
  let speed: SpeedTier = 'economy';
  const items = lines.map((l, n) => {
    const product = products.get(l.productId);
    if (!product) throw new CartProblem('A product in your cart is no longer available.');
    if (!product.available_methods.includes(l.printMethod)) throw new CartProblem(`${product.name} is not offered with that print method.`);
    if (l.color && !product.variants.some((v) => v.color === l.color)) throw new CartProblem(`${product.name} is not available in ${l.color}.`);
    // only a size the colour comes in: another spelling of 2XL would skip its extra and still reach the print shop
    const comes = variantOf(l)?.sizes ?? [], not = comes.length ? Object.keys(l.sizes).find((s) => !comes.includes(s)) : undefined;
    if (not) throw new CartProblem(`${product.name} does not come in size ${not}. Press Change sizes and choose from the list.`);
    const p = priceLine(product, { ...l, setupPaid: done[n]!.length }, markupPct);
    subtotalCents += p.lineTotalCents;
    if (order.indexOf(l.speedTier) > order.indexOf(speed)) speed = l.speedTier;
    return { product_id: product.id, color: l.color, sizes: l.sizes, quantity: p.quantity, print_method: l.printMethod, locations: l.locations,
      specs: { print_size: l.printSize, color_count: l.colorCount, stitch_count: l.stitchCount, thread_colors: l.threadColors, speed_tier: l.speedTier, ...(p.sizeExtraCents ? { size_extra_cents: p.sizeExtraCents } : {}), ...(done[n]!.length ? { setup_done: done[n] } : {}),
        // what the pictures of the order need: the drawing, its colour, and the files of every printed side
        product_type: product.product_type, color_hex: hexOf(l), ...(l.sides.length ? { sides: l.sides } : {}), ...(newArtwork(l.sides, l.designKey) ? { new_artwork: true } : {}) },
      garment_unit_cents: p.garmentUnitCents, decoration_unit_cents: p.decorationUnitCents, unit_cents: p.unitCents, setup_cents: p.setupCents, line_total_cents: p.lineTotalCents,
      design_key: l.designKey, render_key: l.renderKey, product_name: product.name };
  });
  const offered = lines.map((l) => variantOf(l)?.sizes ?? []);
  return { items, subtotalCents, speedTier: speed, offered, hexes: lines.map(hexOf) };
}

export interface Totals { subtotal_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; tax_rate_bps: number; total_cents: number; province: string }

/** What a signed-in rewards member gets by themselves, or one line on how to get it (0178). */
export interface Reward { discount?: { cents: number; pct: number; tier: string; name: string }; note?: string }

/** The totals the checkout page shows before paying: the same functions the order uses. member: who is signed in; undefined where no order can take a member's discount. */
export async function quoteCart(rawItems: unknown, province: string, promoCode?: string | null, markupPct = 0, email?: string | null, member?: string | null): Promise<{ cart: PricedCart; totals: Totals; promo: { ok: boolean; message?: string; code?: string } | null; reward: Reward | null }> {
  const cart = await priceCart(rawItems, markupPct);
  let discount = 0;
  let promo: { ok: boolean; message?: string; code?: string } | null = null;
  if (promoCode && promoCode.trim()) {
    const r = await call<{ ok: boolean; message?: string; code?: string; discount_cents?: number }>('promo_check', promoCode.trim().slice(0, 20), cart.subtotalCents, email?.trim() || null);
    promo = { ok: r.ok, message: r.message, code: r.code };
    if (r.ok) discount = r.discount_cents ?? 0;
  }
  const reward = member === undefined ? null : await call<Reward>('checkout_reward', member, email?.trim() || null, cart.subtotalCents, discount);
  if (reward?.discount) {
    if (promo?.ok) promo.message = 'Your member discount is bigger, so this code stays unused.';
    discount = reward.discount.cents;
  }
  const totals = await call<Totals>('order_totals', cart.subtotalCents, discount, province);
  return { cart, totals, promo, reward };
}

export interface Buyer { name: string; email: string; phone?: string; address: { line1: string; line2?: string; city: string; province: string; postal_code: string }; notes?: string; promoCode?: string; /** the customer who is signed in */ member?: string | null; tenantId?: string; markupPct?: number; storeName?: string }

/** The card processor for checkout (kit seam, REQ-064: Airwallex, nothing on Stripe or Helcim). Airwallex is on only
 *  with its keys (src/server/airwallex.ts); off: the order page shows Interac e-Transfer steps. */
export function checkoutProvider(): CardProvider {
  const p = cardProvider({ PAYMENTS_PROVIDER: env.paymentsProvider, AIRWALLEX_CLIENT_ID: process.env.AIRWALLEX_CLIENT_ID, AIRWALLEX_API_KEY: process.env.AIRWALLEX_API_KEY, ALMASH_ENV: process.env.APP_ENV === 'production' ? 'production' : process.env.APP_ENV });
  return p === 'airwallex' ? (airwallexOnly() ? 'airwallex' : 'off') : p === 'fake' && !env.paymentsFake ? 'off' : p;
}

/** Create the order, then the hosted payment page. Returns where to send the browser. */
export async function startCheckout(rawItems: unknown, b: Buyer, origin: string): Promise<{ order: Order; payUrl: string }> {
  const cart = await priceCart(rawItems, b.markupPct ?? 0);
  const win = expectedWindow(cart.speedTier);
  const p = {
    tenant_id: b.tenantId ?? null, name: b.name, email: b.email, phone: b.phone ?? null, speed_tier: cart.speedTier, notes: b.notes ?? null, promo_code: b.promoCode?.trim() || null, member: b.member ?? null,
    shipping_address: { ...b.address, country: 'CA' }, items: cart.items, expected_from: win.from, expected_to: win.to
  };
  // the same cart sent twice (the back button, a second press, a slow line) opens the order that already waits for payment
  const order = await call<Order>('order_place', p);
  return { order, payUrl: await payForOrder(order, origin) };
}

/** Where an unpaid order is paid (a cart checkout, or an approved quote): the test page in tests, the Airwallex card window
 *  on the order page when Airwallex is on, else the Interac e-Transfer steps on the order page. */
export async function payForOrder(order: Pick<Order, 'id' | 'number' | 'token' | 'total_cents'>, origin: string): Promise<string> {
  const provider = checkoutProvider();
  if (provider === 'fake') {
    await call('order_set_session', order.id, `cs_fake_${order.id}`);
    return `${origin}/checkout/test-pay?token=${order.token}`;
  }
  if (provider === 'airwallex') return `${origin}/order/${order.token}?pay=card`;
  // cards off: the order page shows how to pay by Interac e-Transfer (the order waits as new until Finance records it), and
  // the same steps go out by email, once
  await call('order_etransfer_tell', order.id);
  return `${origin}/order/${order.token}?pay=etransfer`;
}

/** The buyer from a checkout request, and what is missing in plain words (the site's /api/checkout and the app read it here). */
export function readBuyer(b: Record<string, unknown>): { buyer: Omit<Buyer, 'member' | 'tenantId' | 'markupPct' | 'storeName'>; missing: string[] } {
  const a = (b.address && typeof b.address === 'object' ? b.address : {}) as Record<string, unknown>;
  const buyer = { name: str(b.name, 120) ?? '', email: str(b.email, 200) ?? '', phone: str(b.phone, 40), notes: str(b.notes, 2000), promoCode: str(b.promoCode, 20),
    address: { line1: str(a.line1, 200) ?? '', line2: str(a.line2, 200), city: str(a.city, 100) ?? '', province: (str(a.province, 2) ?? '').toUpperCase(), postal_code: str(a.postal_code, 10) ?? '' } };
  const missing: string[] = [];
  if (!buyer.name) missing.push('your name');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(buyer.email)) missing.push('a valid email address');
  if (!buyer.address.line1) missing.push('the street address');
  if (!buyer.address.city) missing.push('the city');
  if (!buyer.address.province) missing.push('the province');
  if (!/^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/.test(buyer.address.postal_code)) missing.push('a Canadian postal code');
  return { buyer, missing };
}
