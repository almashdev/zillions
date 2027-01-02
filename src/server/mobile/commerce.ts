import 'server-only';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { eTransferSteps, readDropInToken } from '@almash/kit/payments';
import { call } from '../db';
import { env } from '../env';
import { airwallexOnly, orderIntent } from '../airwallex';
import { CartProblem, checkoutProvider, priceCart, quoteCart, readBuyer, readCartLine, startCheckout } from '../checkout';
import { decideCart, pricedItems, shareCart, sharedCart } from '../carts';
import { orderDo } from '../order-help';
import { giftAsked, giftDo, giftShop } from '../gift-cards';
import { invoiceByToken } from '../invoices';
import { invoiceView } from '@/features/money/written-invoice';
import { giftState } from '@/lib/gift-cards';
import { customerChangeView } from '../order-change';
import { changePrice, lastWords } from '@/features/orders/change-words';
import { sizesDo, type QuoteList } from '../sizes';
import { orderLine, orderSteps, type Progress } from '@/lib/order-steps';
import { trackingLink } from '@/lib/tracking';
import { longDay, torontoDay } from '@/lib/clock';
import { purchaseOrder } from '../fulfilment';
import { LEAD_KINDS, makeLead } from '../leads';
import { unsentFromApp } from '../unsent';
import { openRoles } from '../careers';
import { careersApply } from './careers';
import { partnerPortal } from '../partners';
import { askChanges, freshProofLink, proofForSign, signFacts, signProof } from '../proofs';
import { approveQuote, askQuoteAgain, quoteByToken, quoteClosed, readApprover } from '../quotes';
import { acceptTerms, saveNotify } from '../r48-actions';
import { reviewSubmit } from '../parity-actions';
import { allowed, callerKey, sha256 } from '../session';
import { customerChat } from '../chat';
import { currentTenant } from '../tenant';
import { homeProducts, siteData } from '../settings';
import { promoWords } from '@/lib/promo';
import { purchaseOrderAction } from '../shop-actions';
import { settleOrderPayment } from '../pay-actions';
import { settleTestPayment } from '../test-pay';
import { saveUpload } from '../uploads';
import { uploadKey } from '@almash/kit/uploads/server';
import { upsellFor } from '../upsell';
import { clientIp } from '@/lib/client-ip';
import { CATALOG_PAGE_SIZE, METHODS, PRODUCT_TYPES } from '@/lib/catalog-filters';
import { CLIPART, FONTS } from '@/lib/editor/assets';
import { BUNDLE_PREFILLS, itemEstimate, LOCATIONS, prefillFromParams, PRODUCT_TYPES as QUOTE_TYPES } from '@/lib/quote-form';
import { clampQty } from '@/lib/price-options';
import { LIVE_QUICK, liveAnswer, liveColour, liveProducts, PICK_FORM, PRICE_FORM, priceAnswer, readPick, readSpec } from '@/lib/tool-answers';
import { calculateLineItemPrice, calculateShipping, getExpectedDeliveryRange, getQtyNudge, getShippingStatus } from '@/lib/pricing/engine';
import { decorationConfig, fromPriceCents, priceLine, usualMethod, bigSizeExtra } from '@/lib/pricing/line';
import { isBigSize } from '@/lib/sizes';
import { PO_STATUS } from '@/features/shop/labels';
import { isPoStep, PRODUCT_REF, payMode, readCatalogQuery, readToken, type TokenKind } from '@/features/mobile/commerce-contract';
import { notifyFields, readNotify, type MobileAnswer } from '@/features/mobile/contract';
import type { Handler } from './portals';
import type { Invoice } from '@/lib/invoice';
import { CANVAS, printBox } from '@/lib/garments';
import { linePicture } from '@/lib/editor/sides';
import type { Order, Product, ProductPrintArea } from '@/types/database';

// The shop half of the native app's API (contract: src/features/mobile/commerce-contract.ts). Every handler calls the
// same server code as the site page it stands for (pricing engine, priceCart, startCheckout, the database functions,
// the page's own server actions); none keeps a second copy of a rule. Public: a link token or a cart is the key, and
// the same token checks as the site run first.
const H = { 'cache-control': 'no-store' };
type Fail = Extract<MobileAnswer<never>, { ok: false }>['code'];
const ok = <T,>(data: T) => Response.json({ ok: true, data } satisfies MobileAnswer<T>, { headers: H });
const fail = (code: Fail, error: string, status = 400) => Response.json({ ok: false, code, error } satisfies MobileAnswer<never>, { status, headers: H });
const gone = (what: string) => fail('not_found', `${what} was not found. Open the newest link we sent you.`, 404);

/** A JSON object body of at most `max` characters (a cart or a checkout is bigger than a form). */
async function readJson(req: Request, max = 16 * 1024): Promise<Record<string, unknown>> {
  const t = await req.text();
  if (t.length > max) throw new RangeError('too big');
  const v: unknown = t ? JSON.parse(t) : {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new SyntaxError('not an object');
  return v as Record<string, unknown>;
}
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const abs = (u: string | null | undefined) => (u ? (u.startsWith('/') ? `${env.origin}${u}` : u) : null);
/** The link token of a read (?t=) or a write (body t), by kind; the same shape check as the site page. */
const tokenOf = (kind: TokenKind, v: unknown) => readToken(kind, v);
const START = { ok: true, message: '' };
const dollarsToCents = (d: number) => Math.round(d * 100);
const missingText = (m: string[]) => `Before you send, please add: ${m.join(', ')}.`;

/** The print box of our garment drawing as shares of the picture: the app lays artwork out on the same drawing as the site. */
const onDrawing = (a: ProductPrintArea): ProductPrintArea => { const b = printBox(a.product_type, a.location), pct = (n: number) => (n / CANVAS) * 100; return b ? { ...a, canvas_x_pct: pct(b.x), canvas_y_pct: pct(b.y), canvas_width_pct: pct(b.w), canvas_height_pct: pct(b.h) } : a; };
const card = (p: Product) => ({ id: p.id, slug: p.slug, name: p.name, brand: p.brand, product_type: p.product_type, base_price_cents: dollarsToCents(p.base_price), methods: p.available_methods, usual_method: usualMethod(p.product_type, p.available_methods),
  colors: p.variants.map((v) => ({ color: v.color, hex: v.color_hex })), image: abs(p.variants[0]?.images?.[0]) });

/** One designed line priced by the editor's own code (the pricing engine and priceLine): what the site shows beside the canvas, in cents. */
async function priceDesign(raw: Record<string, unknown>) {
  await siteData();
  const bd = (raw.sizeBreakdown && typeof raw.sizeBreakdown === 'object' ? raw.sizeBreakdown : {}) as Record<string, unknown>;
  const any = Object.values(bd).some((n) => typeof n === 'number' && n > 0);
  const line = readCartLine({ ...raw, sizeBreakdown: any ? bd : { M: 1 } });   // the editor prices one piece until sizes are typed
  const loaded = await call<{ product: Product } | null>('product_get', line.productId);
  if (!loaded) throw new CartProblem('A product in your cart is no longer available.');
  const { product } = loaded;
  if (!product.available_methods.includes(line.printMethod)) throw new CartProblem(`${product.name} is not offered with that print method.`);
  if (line.color && !product.variants.some((v) => v.color === line.color)) throw new CartProblem(`${product.name} is not available in ${line.color}.`);
  const quantity = Object.values(line.sizes).reduce((a, n) => a + n, 0);
  const cfg = decorationConfig(product, line, quantity);
  const b = calculateLineItemPrice(product.product_type, cfg, line.speedTier);
  const p = priceLine(product, line);
  const nudge = getQtyNudge(quantity, product.product_type, cfg, line.speedTier);
  const ship = getShippingStatus(p.lineTotalCents / 100);
  const [minDays, maxDays] = getExpectedDeliveryRange(line.speedTier);
  const free = (await siteData()).settings.shipping.free_threshold_cents;
  return {
    quantity: p.quantity, garment_unit_cents: p.garmentUnitCents, decoration_unit_cents: p.decorationUnitCents, unit_cents: p.unitCents, setup_cents: p.setupCents, size_extra_cents: p.sizeExtraCents, line_total_cents: p.lineTotalCents,
    speed_multiplier: b.speedMultiplier,
    nudge: nudge.nextTierQty && nudge.savingsPerUnit > 0 ? { next_qty: nudge.nextTierQty, more: nudge.nextTierQty - quantity, saves_per_piece_cents: dollarsToCents(nudge.savingsPerUnit), less_in_total_cents: dollarsToCents(nudge.lessInTotal) } : null,
    shipping: { free: ship.isFreeShipping, until_free_cents: dollarsToCents(ship.amountUntilFree), progress_pct: ship.progressPct, threshold_cents: free },
    delivery_days: [minDays, maxDays]
  };
}

const publicOrder = (o: Order) => ({ number: o.number, /* the app says "Waiting for payment" for new */ status: o.held ? 'new' : o.status, speed_tier: o.speed_tier, customer_name: o.customer_name, shipping_address: o.shipping_address, subtotal_cents: o.subtotal_cents,
  discount_cents: o.discount_cents, promo_code: o.promo_code, member_discount: o.member_discount, shipping_cents: o.shipping_cents, tax_cents: o.tax_cents, total_cents: o.total_cents, paid_cents: o.paid_cents, refunded_cents: o.refunded_cents, owed_cents: o.owed_cents, credit_cents: o.credit_cents, charges: o.charges,
  expected_from: o.expected_from, expected_to: o.expected_to, tracking: o.tracking, created_at: o.created_at,
  items: o.items.map((i) => ({ id: i.id, product_name: i.product_name, color: i.color, sizes: i.sizes, quantity: i.quantity, print_method: i.print_method, locations: i.locations, line_total_cents: i.line_total_cents, has_design: i.has_design, from_catalogue: !!i.product_id, setup_done: !!i.specs.setup_done, ...linePicture(i.specs) })) });

async function orderOf(token: unknown): Promise<Order | null> {
  const t = tokenOf('order', token);
  return t ? call<Order | null>('order_by_token', t) : null;
}

interface PoAnswer { ok: boolean; message: string }
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const answered = (r: PoAnswer, fallback: string) => (r.ok ? ok({ message: r.message }) : fail('refused', r.message || fallback, 422));

export const COMMERCE_HANDLERS: Record<string, Handler> = {
  'GET /shop/products': async ({ url }) => {
    const q = readCatalogQuery(url.searchParams, PRODUCT_TYPES.map((t) => t.value), METHODS.map((m) => m.value));
    const r = await call<{ rows: Product[]; total: number }>('products_list', { type: q.type, method: q.method, q: q.q, limit: CATALOG_PAGE_SIZE, offset: (q.page - 1) * CATALOG_PAGE_SIZE });
    return ok({ rows: r.rows.map(card), total: r.total ?? 0, page: q.page, page_size: CATALOG_PAGE_SIZE, types: PRODUCT_TYPES, methods: METHODS });
  },
  'GET /shop/products/:id': async ({ id }) => {
    const r = id && PRODUCT_REF.test(id) ? await call<{ product: Product; print_areas: ProductPrintArea[] } | null>('product_get', id) : null;
    if (!r) return gone('This product');
    await siteData();
    const p = r.product;
    return ok({ product: { ...card(p), description: p.description, variants: p.variants.map((v) => ({ color: v.color, hex: v.color_hex, sizes: v.sizes, images: v.images.map((u) => abs(u)) })) },
      print_areas: r.print_areas.map(onDrawing), clipart: CLIPART, fonts: FONTS, from_cents: fromPriceCents(p), big_size_extra_cents: p.variants.some((v) => v.sizes.some(isBigSize)) ? dollarsToCents(bigSizeExtra()) : 0, share_url: `${env.origin}/product/${p.slug}` });
  },
  'GET /shop/upsell': async ({ url }) => ok({ rows: (await upsellFor(url.searchParams.get('exclude'))).map(card) }),
  'POST /shop/price': async ({ req }) => {
    try { return ok(await priceDesign(await readJson(req))); }
    catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  // the site's tools: the same words and figures as src/features/tools and the home page, with the choices each form offers
  'POST /shop/tool': async ({ req }) => {
    const b = await readJson(req), { promo } = await siteData();
    if (b.tool === 'price') { const { spec, method, brand } = readSpec(b); return ok({ form: PRICE_FORM, spec, answer: priceAnswer(spec, method, brand) }); }
    if (b.tool === 'picker') return ok({ form: PICK_FORM, answer: readPick(b) });
    if (b.tool === 'live') {
      const products = liveProducts(await homeProducts()), p = products.find((x) => x.type === b.type) ?? products[0];
      if (!p) return fail('not_found', 'No products are on show right now.', 404);
      const colour = liveColour(p, text(b.colour, 60));
      return ok({ offer: promo && { code: promo.code, words: promoWords(promo) }, form: { quick: LIVE_QUICK, products: products.map((x) => ({ value: x.type, label: x.short })) }, colours: p.colours, colour, answer: liveAnswer(p, colour, clampQty(b.quantity === undefined ? 50 : Number(b.quantity))) });
    }
    return fail('bad_request', 'That tool is not available.');
  },
  'POST /shop/upload': async ({ req }) => {
    const r = await saveUpload(req);
    return r.status === 200 ? ok(r.body) : fail('bad_request', String(r.body.message ?? 'The file could not be saved.'), r.status);
  },
  'POST /shop/cart': async ({ req }) => {
    const b = await readJson(req, 400_000);
    if (!Array.isArray(b.items) || b.items.length === 0) return ok({ lines: [], subtotal_cents: 0, shipping_cents: 0, shipping: null });
    try {
      const cart = await priceCart(b.items);
      const sub = cart.subtotalCents / 100;
      const ship = getShippingStatus(sub);
      return ok({ subtotal_cents: cart.subtotalCents, shipping_cents: dollarsToCents(calculateShipping(sub)), shipping: { free: ship.isFreeShipping, until_free_cents: dollarsToCents(ship.amountUntilFree), progress_pct: ship.progressPct },
        lines: cart.items.map((i) => ({ product_name: i.product_name, color: i.color, sizes: i.sizes, quantity: i.quantity, print_method: i.print_method, locations: i.locations, specs: i.specs, unit_cents: i.unit_cents, setup_cents: i.setup_cents, line_total_cents: i.line_total_cents })), offered: cart.offered });
    } catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'GET /shop/checkout': async () => {
    const [{ tax }, gifts] = await Promise.all([siteData(), giftShop()]);
    const provider = checkoutProvider();
    return ok({ gifts: !!gifts, provinces: tax.filter((t) => t.ships).map((t) => ({ code: t.province, name: t.name })), provider, test_pay: provider === 'fake' });
  },
  'POST /shop/totals': async ({ req, me }) => {
    const b = await readJson(req, 400_000);
    try {
      const q = await quoteCart(b.items, text(b.province, 2).toUpperCase() || 'ON', text(b.promoCode, 20), 0, text(b.email, 200), me?.id ?? null);
      const { promo: offer } = await siteData();
      return ok({ totals: q.totals, promo: q.promo, reward: q.reward, offer: offer && { code: offer.code, words: promoWords(offer) } });
    } catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'POST /shop/checkout': async ({ req, me }) => {
    const b = await readJson(req, 400_000);
    const { buyer, missing } = readBuyer(b);
    if (missing.length) return fail('bad_request', missingText(missing), 422);
    try {
      const r = await startCheckout(b.items, { ...buyer, member: me?.id }, env.origin);
      await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/checkout' }).catch(() => {});
      return ok({ number: r.order.number, token: r.order.token, mode: payMode(r.order, checkoutProvider()) });
    } catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'GET /shop/order': async ({ url }) => {
    const order = await orderOf(url.searchParams.get('t'));
    if (!order) return gone('This order');
    const t = order.token!;
    const provider = checkoutProvider();
    const mode = payMode(order, provider);
    const inv = order.owed_cents > 0 && provider !== 'fake' ? await call<Invoice | null>('order_pay_facts', t).catch(() => null) : null;
    const open = inv && inv.balance_cents > 0 ? inv : null;
    const steps = open ? eTransferSteps({ email: open.etransfer_email ?? '', reference: open.number, amountCents: open.balance_cents }) : null;
    const [proofs, p, change, { tax }, gifts] = await Promise.all([call<unknown[]>('order_proofs_public', t).catch(() => []), call<Progress>('order_progress', t), customerChangeView(t), siteData(), giftShop()]);
    return ok({ gift: !!gifts && order.owed_cents > 0, order: publicOrder(order), mode, etransfer: open ? { steps: steps?.steps ?? null, contact: open.contact ?? null, reference: open.number, email: open.etransfer_email, answer: open.etransfer_answer ?? null, amount_cents: open.balance_cents, sent: !!p.etransfer_sent_at, can_cancel: order.status === 'new' && !p.from_quote && !p.etransfer_sent_at && open.paid_cents <= 0, part_paid: open.paid_cents > 0 } : null, proofs, paid: mode === 'paid',
      lead: orderLine(p, mode === 'etransfer'), timeline: ['cancelled', 'refunded'].includes(order.status) ? [] : orderSteps(p, order), artwork_open: p.artwork_open, can_review: order.status === 'delivered' && !p.reviewed, change: { ...change, price: change.view.open ? changePrice(change.view.open) : null, last: change.view.last ? lastWords(change.view.last) : null, provinces: tax.filter((x) => x.ships).map((x) => ({ code: x.province, name: x.name })) }, tracking_url: trackingLink(order.tracking)?.url ?? null });
  },
  'POST /shop/order/do': async ({ req }) => {
    const b = await readJson(req);
    const r = await orderDo(text(b.do, 20), { ...b, token: b.t }, uploadKey(req.headers));
    return r.ok ? ok({ message: r.message ?? '', said: 'said' in r && Array.isArray(r.said) ? r.said : [], items: r.items ?? null, left_out: r.left_out ?? 0 }) : fail('refused', r.message ?? 'That did not go through. Try again.', 422);
  },
  'GET /shop/invoice': async ({ url }) => {
    const i = await invoiceByToken(url.searchParams.get('t') ?? '');
    return i ? ok({ invoice: invoiceView(i) }) : gone('This invoice');
  },
  'GET /shop/gift-cards': async ({ url }) => {
    const t = url.searchParams.get('t'), shop = await giftShop();
    if (!t) return shop ? ok({ shop, today: torontoDay(), last: torontoDay(365) }) : gone('This page');
    const g = await giftAsked(t);
    return g ? ok({ card: g, state: giftState(g) }) : gone('This gift card');
  },
  'POST /shop/gift-cards': async ({ req }) => {
    const b = await readJson(req, 4000), r = await giftDo(text(b.do, 20), b);
    return r.ok ? ok({ message: r.message ?? '', token: r.token ?? null }) : fail('refused', r.message ?? 'That did not go through. Try again.', 422);
  },
  'POST /shop/sizes': async ({ req }) => {
    const b = await readJson(req, 30_000);
    try { const r = await sizesDo(text(b.do, 20), b); return r.ok ? ok(r) : fail('refused', r.message ?? 'That did not go through. Try again.', 422); }
    catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'POST /shop/cart-link': async ({ req, me }) => {
    try { const r = await shareCart(await readJson(req, 400_000), { customerId: me?.id }); return ok({ token: r.token, url: `${env.origin}/cart/shared/${r.token}` }); }
    catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'GET /shop/cart-link': async ({ url }) => {
    const c = await sharedCart(tokenOf('cart', url.searchParams.get('t')) ?? '');
    // the app is the Zillions shop: a cart of a print shop's store opens on that store's own site
    if (!c || c.tenant_id !== (await currentTenant())?.id) return gone('This cart');
    const head = { owner_name: c.owner_name, note: c.note, status: c.status, decided_by: c.decided_by, decided_note: c.decided_note, created_at: c.created_at };
    try { const q = await quoteCart(c.items, 'ON'); return ok({ ...head, items: pricedItems(c.items, q.cart), subtotal_cents: q.totals.subtotal_cents, shipping_cents: q.totals.shipping_cents, problem: null }); }
    catch (e) { if (e instanceof CartProblem) return ok({ ...head, items: [], subtotal_cents: 0, shipping_cents: 0, problem: e.message }); throw e; }
  },
  'POST /shop/cart-link/decide': async ({ req }) => {
    const b = await readJson(req);
    const c = await decideCart({ ...b, token: b.t });
    return ok({ status: c.status });
  },
  'POST /shop/order/card': async ({ req }) => {
    const b = await readJson(req);
    const order = await orderOf(b.t);
    if (!order) return gone('This order');
    if (order.owed_cents <= 0) return fail('refused', 'Nothing is owed on this order any more. Pull down to see it as it is now.', 409);
    const a = checkoutProvider() === 'airwallex' ? airwallexOnly() : null;
    if (!a) return fail('refused', 'Card payments are paused. Pay by Interac e-Transfer.', 409);
    const i = await orderIntent(a, order).catch(() => null);
    // paid already, or on its way: never ask for the money again
    if (i?.status === 'succeeded' || i?.status === 'processing') return fail('in_hand', 'Your card payment is being checked. This page updates when it is done.', 409);
    const t = i?.clientSecret ? readDropInToken(i.clientSecret) : null;
    if (!i || !t) return fail('refused', 'The card form could not open. Pay by Interac e-Transfer.', 502);
    // exactly what the provider's native sheet needs: the payment, its client secret, the money. Nothing else.
    return ok({ intent_id: t.intent, client_secret: t.secret, currency: t.currency.toUpperCase(), env: t.env, amount_cents: i.amountCents, country_code: 'CA' });
  },
  'POST /shop/order/settle': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('order', b.t);
    if (!t) return gone('This order');
    const r = await settleOrderPayment(t);
    return r.ok ? ok({ paid: true }) : fail('refused', r.message ?? 'The payment could not be confirmed.', 422);
  },
  'POST /shop/order/test-pay': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('order', b.t);
    const failed = b.outcome === 'fail';
    const o = t ? await settleTestPayment(t, failed) : null;
    return o ? ok({ paid: !failed }) : gone('This test payment');
  },
  'POST /shop/order/proof': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('order', b.t);
    const sign = t ? await freshProofLink(t).catch(() => null) : null;
    return sign ? ok({ sign_token: sign }) : fail('not_found', 'There is no proof waiting for your approval.', 404);
  },
  'GET /shop/quote-form': async ({ url }) => {
    const bundle = url.searchParams.get('bundle') ?? '';
    return ok({ product_types: QUOTE_TYPES, locations: LOCATIONS, prefill: Object.hasOwn(BUNDLE_PREFILLS, bundle) ? BUNDLE_PREFILLS[bundle] : null, first: prefillFromParams((k) => url.searchParams.get(k)) });
  },
  'POST /shop/estimate': async ({ req }) => {
    const b = await readJson(req, 60_000);
    await siteData();
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20);
    const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    return ok({ rows: items.map((x) => {
      const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      const est = itemEstimate({ productType: text(r.productType, 40), quantity: Math.min(1_000_000, Math.max(1, Math.floor(num(r.quantity, 1)))), method: r.method as 'dtg', locations: Array.isArray(r.locations) ? (r.locations.slice(0, 8) as []) : [],
        colorCount: num(r.colorCount, 1), stitchCount: num(r.stitchCount, 8000), threadColors: num(r.threadColors, 1), printSize: 'large', speedTier: (['economy', 'standard', 'rush'].includes(String(r.speedTier)) ? r.speedTier : 'economy') as 'economy' });
      return est ? { low_cents: dollarsToCents(est.low), high_cents: dollarsToCents(est.high) } : null;
    }) });
  },
  'GET /shop/contact': async () => { const t = await currentTenant(); return ok({ email: t?.contact_email ?? null, phone: t?.contact_phone ?? null }); },
  // the site's chat bubble, for the app's chat page: the same words, the same limits
  'POST /shop/chat': async ({ req, me }) => {
    const b = await readJson(req, 20_000);
    if (b.action !== 'poll' && b.action !== 'typing' && !(await allowed('chat', 30, '1 minute'))) return fail('rate', 'Too many requests. Try again in a minute.', 429);
    return ok(await customerChat(b, me));
  },
  'POST /shop/lead': async ({ req }) => {
    const b = await readJson(req, 60_000);
    const kind = LEAD_KINDS.find((k) => k === b.kind) ?? 'contact';
    const r = await makeLead({ ...b, kind, path: { quote: '/quote', contact: '/contact', supplier: '/for-print-shops', partner: '/partners' }[kind] }, 'app');
    if (r.status === 200) return ok(r.body);
    const m = Array.isArray(r.body.missing) ? (r.body.missing as string[]) : [];
    return fail('bad_request', m.length ? missingText(m) : String(r.body.message ?? 'We could not send this. Try again in a minute.'), 422);
  },
  'POST /shop/typed': async ({ req }) => { await unsentFromApp(await readJson(req, 2048)); return ok({}); },
  'GET /careers': async ({ url }) => {
    const { roles, allRolesUrl, reachable } = await openRoles(url.searchParams.get('all') === '1');
    return ok({ roles, all_roles_url: allRolesUrl, reachable });
  },
  'POST /careers/apply': ({ req }) => careersApply(req),
  'POST /unsubscribe': async ({ req }) => {
    const t = tokenOf('unsubscribe', (await readJson(req)).t);
    const r = t ? await call<{ ok: boolean }>('unsubscribe', t) : { ok: false };
    return ok({ done: r.ok });
  },
  'GET /notify-link': async ({ url }) => {
    const t = tokenOf('notify', url.searchParams.get('t'));
    const view = t ? await call<unknown>('notify_by_token', t).catch(() => null) : null;
    return view ? ok(view) : gone('This notification link');
  },
  'POST /notify-link': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('notify', b.t);
    if (!t) return gone('This notification link');
    const r = await saveNotify(START, form({ _as: 'token', _token: t, ...notifyFields(readNotify(b)) }));
    if (!r.ok) return fail('refused', r.message, 422);
    const view = await call<unknown>('notify_by_token', t).catch(() => null);
    return view ? ok(view) : gone('This notification link');
  },
  'GET /quote-link': async ({ url }) => {
    const t = tokenOf('quote', url.searchParams.get('t'));
    const q = t ? await quoteByToken(t).catch(() => null) : null;
    if (!q) return gone('This quote');
    const [{ tax }, lists] = await Promise.all([siteData(), call<QuoteList[]>('size_lists_of_quote', t!)]);
    return ok({ quote: q, closed: quoteClosed(q, (d) => (d ? longDay(d) : '')), lists, etransfer: checkoutProvider() === 'off', provinces: tax.filter((x) => x.ships).map((x) => ({ code: x.province, name: x.name })) });
  },
  'POST /quote-link/totals': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('quote', b.t), province = text(b.province, 2).toUpperCase();
    if (!t || !/^[A-Z]{2}$/.test(province)) return gone('This quote');
    const totals = await call<Record<string, number> | null>('quote_totals', t, province);
    return totals ? ok({ totals }) : fail('refused', 'This quote is no longer open.', 409);
  },
  'POST /quote-link/approve': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('quote', b.t);
    const q = t ? await quoteByToken(t) : null;
    if (!t || !q) return gone('This quote');
    const { approver, missing } = readApprover(b, q);
    if (missing.length) return fail('bad_request', missingText(missing), 422);
    try {
      const r = await approveQuote(t, approver, env.origin);
      await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/q' }).catch(() => {});
      return ok({ number: r.number, order_token: r.orderToken, mode: payMode({ status: 'new', owed_cents: 1 }, checkoutProvider()) });
    } catch (e) { if (e instanceof CartProblem) return fail('bad_request', e.message); throw e; }
  },
  'POST /quote-link/decline': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('quote', b.t);
    if (!t) return gone('This quote');
    const r = await call<{ ok: boolean; message?: string }>('quote_decline', t, text(b.reason, 1000) || null);
    return r.ok ? ok({ declined: true }) : fail('refused', r.message ?? 'This quote could not be declined.', 409);
  },
  'POST /quote-link/again': async ({ req }) => {
    const t = tokenOf('quote', (await readJson(req)).t);
    if (!t) return gone('This quote');
    const r = await askQuoteAgain(t);
    return r.ok ? ok({ message: r.message }) : fail('refused', r.message, 409);
  },
  'GET /purchase-order': async ({ url }) => {
    const t = tokenOf('po', url.searchParams.get('t'));
    const po = t ? await purchaseOrder(t).catch(() => null) : null;
    return po ? ok({ po, status_label: PO_STATUS[po.status] ?? po.status, status_labels: PO_STATUS }) : gone('This purchase order');
  },
  'POST /purchase-order': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('po', b.t);
    if (!t || !isPoStep(b.step)) return fail('bad_request', 'That action is not available.');
    const f: Record<string, string> = { token: t, _do: b.step };
    for (const k of ['expected_on', 'provider_ref', 'carrier', 'tracking', 'note']) if (typeof b[k] === 'string') f[k] = b[k] as string;
    return answered(await purchaseOrderAction(START, form(f)), 'That did not go through. Try again.');
  },
  'GET /proof': async ({ url }) => {
    const t = url.searchParams.get('t') ?? '';
    const [facts, proof] = tokenOf('sign', t) ? await Promise.all([signFacts(t).catch(() => null), proofForSign(t).catch(() => null)]) : [null, null];
    if (!facts || !proof) return gone('This proof');
    return ok({ order_number: proof.order_number, order_token: proof.order_token, version: proof.version, note: proof.note, image: proof.content_type === 'image/png' || proof.content_type === 'image/jpeg',
      file_url: `${env.origin}/sign/${t}/proof`, status: facts.status, signer_name: facts.signer_name, content_sha256: facts.content_sha256, consent_text: CONSENT_TEXT, blocks: facts.blocks.filter((x) => x.t !== 'title') });
  },
  'POST /proof/sign': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('sign', b.t);
    if (!t) return gone('This proof');
    const r = await signProof(t, text(b.name, 120), b.consent === true, text(b.content, 64), clientIp((n) => req.headers.get(n)), `ZillionsApp ${req.headers.get('user-agent') ?? ''}`.slice(0, 400));
    return r.ok ? ok({ signed: true }) : fail('refused', r.message ?? 'This link is not valid.', 422);
  },
  'POST /proof/changes': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('sign', b.t);
    if (!t) return gone('This proof');
    const r = await askChanges(t, text(b.note, 2000));
    return r.ok ? ok({ asked: true }) : fail('refused', 'This link is not valid.', 422);
  },
  'GET /partner-page': async ({ url }) => {
    const t = tokenOf('partner', url.searchParams.get('t'));
    const p = t ? await partnerPortal(t) : null;
    if (!t || !p) return gone('This partner page');
    const extra = await call<{ pending: unknown; notify_token: string | null } | null>('portal_terms', 'partner', sha256(t)).catch(() => null);
    return ok({ partner: p, link: `${env.origin}/r/${p.code}`, pending_terms: extra?.pending ?? null, notify_token: extra?.notify_token ?? null });
  },
  'POST /partner-page/terms': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('partner', b.t);
    if (!t) return gone('This partner page');
    return answered(await acceptTerms(START, form({ audience: 'partner', version: String(Number(b.version) || 0), _key: t })), 'Those terms were not found.');
  },
  'GET /review': async ({ url }) => {
    const t = tokenOf('review', url.searchParams.get('t'));
    const v = t ? await call<unknown>('order_review_by_token', t).catch(() => null) : null;
    return v ? ok(v) : gone('This review link');
  },
  'POST /review': async ({ req }) => {
    const b = await readJson(req);
    const t = tokenOf('review', b.t);
    if (!t) return gone('This review link');
    return answered(await reviewSubmit(START, form({ token: t, rating: String(Number(b.rating) || 0), comment: text(b.comment, 2000) })), 'This review could not be sent.');
  }
};
