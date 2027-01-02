// The shop half of the Zillions API client (server contract: src/features/mobile/commerce-contract.ts in the site).
// Pure TypeScript: no React Native import, so it runs under node --test. Every call is public: a link token or a cart is
// the key. A token goes in the query on reads and in the body on writes, never in the path.
import type { Poll } from '@almash/kit/chat/visitor-state';
import type { Answer } from './api.ts';
import type { SiteItem } from './cart.ts';

export type Money = number;   // integer cents
export interface Swatch { color: string; hex: string }
export interface ProductCard { id: string; slug: string; name: string; brand: string; product_type: string; base_price_cents: Money; methods: string[]; /** the one the designer opens on */ usual_method: PrintMethod; colors: Swatch[]; image: string | null }
export interface Variant { color: string; hex: string; sizes: string[]; images: Array<string | null> }
export interface PrintArea { id: string; location: string; label: string; max_width_inches: number; max_height_inches: number; canvas_x_pct: number; canvas_y_pct: number; canvas_width_pct: number; canvas_height_pct: number; available_methods: string[] }
export interface ProductDetail extends ProductCard { description: string; variants: Variant[] }
export interface Catalog { rows: ProductCard[]; total: number; page: number; page_size: number; types: Array<{ value: string; label: string }>; methods: Array<{ value: string; label: string }> }
export interface ProductFull { product: ProductDetail; print_areas: PrintArea[]; clipart: Array<{ id: string; label: string; path: string; line?: boolean }>; fonts: string[]; from_cents: Money; big_size_extra_cents?: Money; share_url: string }

export type PrintMethod = 'screen_print' | 'embroidery' | 'dtf' | 'dtg';
export type SpeedTier = 'economy' | 'standard' | 'rush';
export type PrintSize = 'small' | 'medium' | 'large' | 'custom';
/** The files and the preview of one printed side, by address. */
export interface Side { location: string; files: string[]; render: string | null }
/** One designed line, as the site's cart keeps it (src/lib/cart/cartStore.ts) and the server reads it (readCartLine). */
export interface LineSpec {
  productId: string; color: string; sizeBreakdown: Record<string, number>; printMethod: PrintMethod; locations: string[];
  specs: { color_count?: number; stitch_count?: number; thread_colors?: number; print_size: PrintSize }; speedTier: SpeedTier;
  designFileUrl?: string | null; canvasRenderUrl?: string | null; sides?: Side[];
}
export interface Priced {
  quantity: number; garment_unit_cents: Money; decoration_unit_cents: Money; unit_cents: Money; setup_cents: Money; size_extra_cents?: Money; line_total_cents: Money; speed_multiplier: number;
  nudge: { next_qty: number; more: number; saves_per_piece_cents: Money; less_in_total_cents?: Money } | null;
  shipping: { free: boolean; until_free_cents: Money; progress_pct: number; threshold_cents: Money }; delivery_days: [number, number];
}
export interface CartLinePriced { product_name: string; color: string; sizes: Record<string, number>; quantity: number; print_method: string; locations: string[]; specs: Record<string, unknown>; unit_cents: Money; setup_cents: Money; line_total_cents: Money }
export interface CartSummary { subtotal_cents: Money; shipping_cents: Money; shipping: { free: boolean; until_free_cents: Money; progress_pct: number } | null; lines: CartLinePriced[]; offered?: string[][] }
export interface Province { code: string; name: string }
export type PayMode = 'card' | 'etransfer' | 'test' | 'paid' | 'closed';
export interface CheckoutInfo { provinces: Province[]; provider: string; test_pay: boolean; /** gift cards are sold or can be used; missing in a kept answer from before 0244 */ gifts?: boolean }
export interface Totals { subtotal_cents: Money; discount_cents: Money; shipping_cents: Money; tax_cents: Money; tax_rate_bps: number; total_cents: Money; province: string }
/** what a signed-in rewards member gets by themselves, or one line on how to get it */
export interface Reward { discount?: { pct: number; tier: string; name: string }; note?: string }
export interface Buyer { name: string; email: string; phone: string; notes: string; promoCode: string; address: { line1: string; line2: string; city: string; province: string; postal_code: string } }
export interface OrderView {
  number: string; status: string; speed_tier: string; customer_name: string; shipping_address: { line1: string; line2?: string | null; city: string; province: string; postal_code: string };
  subtotal_cents: Money; discount_cents: Money; promo_code: string | null; member_discount?: boolean; shipping_cents: Money; tax_cents: Money; total_cents: Money; paid_cents: Money; refunded_cents: Money; owed_cents: Money; credit_cents: Money; charges: Array<{ id: string; what: string; amount_cents: Money; at: string }>;
  expected_from: string | null; expected_to: string | null; tracking: string | null; created_at: string;
  items: Array<{ id: string; product_name: string; color: string; sizes: Record<string, number>; quantity: number; print_method: string; locations: string[]; line_total_cents: Money; has_design: boolean; from_catalogue: boolean; setup_done?: boolean; product_type?: string | null; hex?: string | null; sides?: Side[] }>;
}
export interface ProofRow { id: string; version: number; status: string; note: string | null; changes_note: string | null; sent_at: string | null; decided_at: string | null; document_id: string; filename: string | null; signed_document_id: string | null; signed_at: string | null }
export interface OrderStep { key: string; title: string; text: string; state: 'done' | 'now' | 'later' }
/** A change to a confirmed order: the one that waits, or the lines to ask for one. Every word and figure is made on the server. */
export interface OrderChangeInfo { view: { stop: string | null; pieces_stop: string | null; open: { id: string; asked_by: 'customer' | 'staff'; lines: string[]; note?: string; until: string } | null }; lines: Array<{ item: string; name: string; color: string; sizes: Record<string, number>; quantity: number; offered: string[] }>; price: string | null; last: string | null; provinces: Province[] }
export interface OrderPage { order: OrderView; mode: PayMode; etransfer: { steps: string[] | null; contact: string | null; reference: string; email: string | null; answer?: string | null; amount_cents: Money; sent: boolean; can_cancel: boolean; part_paid?: boolean } | null; proofs: ProofRow[]; paid: boolean;
  lead: string; timeline: OrderStep[]; artwork_open: boolean; can_review: boolean; tracking_url: string | null; /** missing in an answer this phone kept from before 0239 */ change?: OrderChangeInfo; /** a gift card can pay what is owed */ gift?: boolean }
export interface GiftShop { shop: { enabled: boolean; amounts_cents: Money[]; min_cents: Money; max_cents: Money }; today: string; last: string }
/** An invoice without an order, worded by the server (the site's src/features/money/written-invoice.ts). */
export interface InvoiceView { number: string | null; token: string; stands: string; settled: boolean; seller: string; contact: string | null; note: string | null; facts: Array<[string, string]>; lines: Array<{ what: string; detail: string; cents: string }>; totals: Array<[string, string]>;
  payments: string[]; pay: { amount: string; send: string; due: string; to: string | null; answer: string | null } | null }
export interface GiftAsked { card: { number: string; status: string; cents: Money; said_at: string | null; etransfer_email: string | null; answer: string | null; contact: string | null }; /** where the card is, in words */ state: string }
export interface SizeListView { title: string; color: string; sizes: string[]; open: boolean; closes_on: string | null; people: number; mine: { name: string; size: string; quantity: number } | null }
export interface SizeListManage { token: string; title: string; color: string; sizes: string[]; status: string; open: boolean; closes_on: string | null; target: number | null; cart_line: (SiteItem & { id: string }) | null; quote_token: string | null; quote_number: string | null;
  used_at: string | null; used_sizes: Record<string, number> | null; counts: Record<string, number>; pieces: number; answers: Array<{ id: string; name: string; size: string; quantity: number; at: string }> }
export interface SharedCartView { owner_name: string; note: string | null; status: 'open' | 'approved' | 'changes'; decided_by: string | null; decided_note: string | null; created_at: string; items: SiteItem[]; subtotal_cents: Money; shipping_cents: Money; problem: string | null }
export interface QuoteListRow { line_no: number; manage_token: string; pieces: number; target: number; used_sizes: Record<string, number> | null }
export interface CardSession { intent_id: string; client_secret: string; currency: string; env: 'prod' | 'demo'; amount_cents: Money; country_code: string }
export interface QuoteForm { product_types: Array<{ value: string; label: string }>; locations: Array<{ value: string; label: string }>; prefill: Array<{ productType: string; productStyle: string; quantity: number; method: PrintMethod; colorCount?: number; stitchCount?: number; threadColors?: number; locations: string[] }> | null; first?: Partial<{ productType: string; productStyle: string; quantity: number; method: PrintMethod; colorCount: number }> | null }
type Option<T = string> = { value: T; label: string; hint?: string };
export interface PriceSpec { type: string; quantity: number; colours: number; size: string; places: number; dark: boolean; speed: string }
/** The promo of today, in the site's words. */
export interface Offer { code: string; words: string }
/** The answers of the site's tools: every word and figure is made there. */
export interface Tools {
  price: { form: { quick: number[]; products: Array<Option & { dark: boolean }>; colours: Option<number>[]; sizes: Option[]; places: Option<number>[]; speeds: Option[] }; spec: PriceSpec;
    answer: { method: string; each: string; total: string; what: string; setup: string; delivery: string; rows: Array<{ method: string; label: string; each: string; pct: number; lowest: boolean }>; left_out: string | null; next: string | null; design: string; quote: string } };
  picker: { form: { quick: number[]; garments: Option[]; arts: Option[] }; answer: { method: string; why: string; each: string; line: string; other: string | null; quote: string; about: { label: string; href: string } } };
  live: { offer?: Offer | null; form: { quick: number[]; products: Option[] }; colours: Array<{ color: string; color_hex: string }>; colour: string;
    answer: { type: string; hex: string; ink: string; stitched: boolean; name: string; each: string; total: string; line: string; delivery: string; button: string; href: string } };
}
export interface EstimateItem { productType: string; quantity: number; method: PrintMethod; locations: string[]; colorCount: number; stitchCount: number; threadColors: number; speedTier: SpeedTier }
export interface Role { id: string; title: string; summary: string | null; location: string | null; type: string | null; applyUrl: string; applicantCountries: string[]; business?: string }
export interface PublicQuote {
  number: string; token: string; customer_name: string; lines: Array<{ description: string; print_method: string; quantity: number; unit_cents: Money; setup_cents: Money; line_total_cents: Money }>;
  subtotal_cents: Money; discount_cents: Money; note: string | null; status: 'sent' | 'approved' | 'declined' | 'expired' | 'withdrawn'; expires_at: string | null; order_token: string | null; order_paid: boolean | null;
  version: number; order_due_cents: Money | null; asked_again: boolean;
}
export interface PurchaseOrder { number: string; status: string; provider_name: string; ship_to: Record<string, string>; total_cents: Money; expected_on: string | null; carrier: string | null; tracking: string | null; provider_ref: string | null; lines: Array<{ provider_sku: string | null; style: string; color: string; size: string; qty: number; cost_cents: Money }> }
export type SignBlock = { t: 'h' | 'li' | 'p'; text: string };
export interface ProofPage { order_number: string; order_token: string; version: number; note: string | null; image: boolean; file_url: string; status: string; signer_name: string; content_sha256: string; consent_text: string; blocks: SignBlock[] }
export interface Partner { name: string; code: string; status: string; commission_pct: number; clicks: number; pending_cents: Money; approved_cents: Money; paid_cents: Money; approve_days: number; cookie_days: number; commissions: Array<{ order_number: string; on: string; amount_cents: Money; status: string }> }
export interface PartnerPage { partner: Partner; link: string; pending_terms: { audience: string; version: number; summary: string; url: string; published: string } | null; notify_token: string | null }
export interface NotifyView { audience: string; profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number }; topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }> }
export interface ReviewView { number: string; can_review: boolean; delivered: boolean; rating: number | null; comment: string | null }

type Init = { method: string; headers: Record<string, string>; body?: string | FormData };
type Fetch = (url: string, init: Init) => Promise<{ status: number; json: () => Promise<unknown> }>;
export const NO_CONNECTION = 'No connection. Check your signal and try again.';

/** Proves this is the real app on a real device for one request body: the JSON for the x-attest header, or null when this
 *  phone cannot (the server then decides: it only records in log mode and refuses in enforce mode). */
export type Attester = (body: string) => Promise<string | null>;

export function createShopApi(base: string, build: number, f: Fetch = fetch as unknown as Fetch, attest?: Attester, signedIn?: () => Promise<string | null>) {
  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, signed = false, key?: string, mine = false): Promise<Answer<T>> {
    const headers: Record<string, string> = { accept: 'application/json', 'x-zillions-build': String(build) };
    if (key) headers['idempotency-key'] = key;
    // checkout names the signed-in customer, so a member's discount is shown and given (0178)
    const token = mine && signedIn ? await signedIn().catch(() => null) : null;
    if (token) headers.authorization = `Bearer ${token}`;
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
    if (body !== undefined && !multipart) headers['content-type'] = 'application/json';
    try {
      const text = body === undefined || multipart ? undefined : JSON.stringify(body);
      // the proof covers these exact bytes, so the string is made once and sent as is
      if (signed && attest && text !== undefined) { const proof = await attest(text).catch(() => null); if (proof) headers['x-attest'] = proof; }
      const r = await f(`${base}${path}`, { method, headers, body: text ?? (multipart ? (body as FormData) : undefined) });
      const j = (await r.json().catch(() => null)) as Answer<T> | null;
      if (j && typeof j === 'object' && 'ok' in j) return j;
      return { ok: false, code: 'refused', error: 'Something went wrong. Try again.' };
    } catch {
      return { ok: false, code: 'offline', error: NO_CONNECTION };
    }
  }
  const q = (t: string) => `?t=${encodeURIComponent(t)}`;
  return {
    catalog: (o: { type?: string; method?: string; q?: string; page?: number }) => {
      const p = new URLSearchParams();
      if (o.type) p.set('type', o.type);
      if (o.method) p.set('method', o.method);
      if (o.q) p.set('q', o.q);
      if (o.page && o.page > 1) p.set('page', String(o.page));
      const s = p.toString();
      return call<Catalog>('GET', `/shop/products${s ? `?${s}` : ''}`);
    },
    product: (ref: string) => call<ProductFull>('GET', `/shop/products/${encodeURIComponent(ref)}`),
    upsell: (exclude: string) => call<{ rows: ProductCard[] }>('GET', `/shop/upsell?exclude=${encodeURIComponent(exclude)}`),
    price: (line: LineSpec) => call<Priced>('POST', '/shop/price', line),
    /** A file picked on the phone: { uri, name, type } is what React Native's FormData sends as a file. */
    upload: (file: { uri: string; name: string; type: string }, kind: 'design' | 'render') => {
      const f2 = new FormData();
      f2.append('file', file as unknown as Blob);
      f2.append('kind', kind);
      return call<{ key: string; url: string; previewable: boolean }>('POST', '/shop/upload', f2);
    },
    cart: (items: LineSpec[]) => call<CartSummary>('POST', '/shop/cart', { items }),
    checkoutInfo: () => call<CheckoutInfo>('GET', '/shop/checkout'),
    totals: (items: LineSpec[], province: string, promoCode: string, email = '') => call<{ totals: Totals; promo: { ok: boolean; message?: string } | null; offer?: Offer | null; reward?: Reward | null }>('POST', '/shop/totals', { items, province, promoCode, email }, false, undefined, true),
    checkout: (items: LineSpec[], b: Buyer) => call<{ number: string; token: string; mode: PayMode }>('POST', '/shop/checkout', { items, ...b }, false, undefined, true),
    order: (t: string) => call<OrderPage>('GET', `/shop/order${q(t)}`),
    card: (t: string) => call<CardSession>('POST', '/shop/order/card', { t }),
    settle: (t: string) => call<{ paid: boolean }>('POST', '/shop/order/settle', { t }),
    testPay: (t: string, outcome: 'pay' | 'fail') => call<{ paid: boolean }>('POST', '/shop/order/test-pay', { t, outcome }),
    freshProof: (t: string) => call<{ sign_token: string }>('POST', '/shop/order/proof', { t }),
    orderDo: (t: string, what: 'sent' | 'cancel' | 'artwork' | 'again' | 'change' | 'gift', b: Record<string, string> = {}, key?: string) => call<{ message: string; said: string[]; items: SiteItem[] | null; left_out: number }>('POST', '/shop/order/do', { ...b, t, do: what }, false, key),
    giftShop: () => call<GiftShop>('GET', '/shop/gift-cards'),
    invoice: (t: string) => call<{ invoice: InvoiceView }>('GET', `/shop/invoice${q(t)}`),
    giftAsked: (t: string) => call<GiftAsked>('GET', `/shop/gift-cards${q(t)}`),
    giftDo: (what: 'ask' | 'said' | 'balance', b: Record<string, string>) => call<{ message: string; token: string | null }>('POST', '/shop/gift-cards', { ...b, do: what }),
    sizesMake: (b: { quote: string; line: number } | { title: string; color: string; sizes: string[]; cart_line: unknown }) => call<{ token: string; manage_token: string }>('POST', '/shop/sizes', { do: 'make', ...b }),
    sizesMine: (token: string, key: string, answer?: { name: string; size: string; quantity: number }) => call<{ list: SizeListView; key?: string }>('POST', '/shop/sizes', { do: answer ? 'answer' : 'view', token, key, ...answer }),
    sizesManage: (token: string, what: 'manage' | 'close' | 'open' | 'last_day' | 'remove' | 'add' | 'use', b: Record<string, unknown> = {}) => call<{ list: SizeListManage }>('POST', '/shop/sizes', { do: what, token, ...b }),
    cartLink: (items: unknown[], b: { name: string; email: string; note: string }) => call<{ token: string; url: string }>('POST', '/shop/cart-link', { items, ...b }),
    sharedCart: (t: string) => call<SharedCartView>('GET', `/shop/cart-link${q(t)}`),
    sharedCartDecide: (t: string, b: { approve: boolean; name: string; note: string }) => call<{ status: string }>('POST', '/shop/cart-link/decide', { t, ...b }),
    quoteForm: (from: Record<string, string>) => call<QuoteForm>('GET', `/shop/quote-form${Object.keys(from).length ? `?${new URLSearchParams(from)}` : ''}`),
    /** What a tool of the site answers for these choices (src/lib/tool-answers.ts there). */
    tool: <T extends keyof Tools>(tool: T, choices: Record<string, unknown>) => call<Tools[T]>('POST', '/shop/tool', { tool, ...choices }),
    estimate: (items: EstimateItem[]) => call<{ rows: Array<{ low_cents: Money; high_cents: Money } | null> }>('POST', '/shop/estimate', { items }),
    contact: () => call<{ email: string | null; phone: string | null }>('GET', '/shop/contact'),
    typed: (b: Record<string, unknown>) => call<object>('POST', '/shop/typed', b),
    /** one request of the live chat, as the signed-in customer: their chat answers only to them; null: no signal, or refused */
    chat: async (b: Record<string, unknown>): Promise<Poll | null> => { const r = await call<Poll>('POST', '/shop/chat', b, false, undefined, true); return r.ok ? r.data : null; },
    lead: (b: { kind: 'contact' | 'quote' | 'supplier' | 'partner'; name: string; email: string; phone: string; message: string; detail?: unknown }) => call<{ ok: boolean; estimate?: { low_cents: Money; high_cents: Money } | null }>('POST', '/shop/lead', b),
    careers: (all = false) => call<{ roles: Role[]; all_roles_url: string; reachable: boolean }>('GET', all ? '/careers?all=1' : '/careers'),
    careersApply: (b: { role: string; name: string; email: string; phone: string; country: string; experience: string; about: string }) => call<{ applied: boolean }>('POST', '/careers/apply', b, true),
    attestChallenge: (purpose: 'register' | 'form') => call<{ challenge: string }>('GET', `/attest/challenge?purpose=${purpose}`),
    attestRegister: (b: { keyId: string; attestation: string; challenge: string }) => call<{ registered: boolean }>('POST', '/attest/register', b),
    unsubscribe: (t: string) => call<{ done: boolean }>('POST', '/unsubscribe', { t }),
    notifyView: (t: string) => call<NotifyView>('GET', `/notify-link${q(t)}`),
    notifySave: (t: string, b: { topics: Record<string, { email: boolean; push: boolean; text: boolean }>; cadence: string; quiet_on: boolean; quiet_from: string; quiet_until: string }) => call<NotifyView>('POST', '/notify-link', { t, ...b }),
    quote: (t: string) => call<{ quote: PublicQuote; /** what happened, when it is closed */ closed: string | null; provinces: Province[]; lists: QuoteListRow[]; etransfer: boolean }>('GET', `/quote-link${q(t)}`),
    quoteTotals: (t: string, province: string) => call<{ totals: Totals }>('POST', '/quote-link/totals', { t, province }),
    quoteApprove: (t: string, b: { version: number; name: string; phone: string; address: Buyer['address'] }) => call<{ number: string; order_token: string | null; mode: PayMode }>('POST', '/quote-link/approve', { t, ...b }),
    quoteDecline: (t: string, reason: string) => call<{ declined: boolean }>('POST', '/quote-link/decline', { t, reason }),
    quoteAgain: (t: string) => call<{ message: string }>('POST', '/quote-link/again', { t }),
    po: (t: string) => call<{ po: PurchaseOrder; status_label: string; status_labels: Record<string, string> }>('GET', `/purchase-order${q(t)}`),
    poAct: (t: string, step: 'confirm' | 'shipped' | 'problem', fields: Record<string, string>) => call<{ message: string }>('POST', '/purchase-order', { t, step, ...fields }),
    proof: (t: string) => call<ProofPage>('GET', `/proof${q(t)}`),
    proofSign: (t: string, name: string, consent: boolean, content: string) => call<{ signed: boolean }>('POST', '/proof/sign', { t, name, consent, content }),
    proofChanges: (t: string, note: string) => call<{ asked: boolean }>('POST', '/proof/changes', { t, note }),
    partner: (t: string) => call<PartnerPage>('GET', `/partner-page${q(t)}`),
    partnerTerms: (t: string, version: number) => call<{ message: string }>('POST', '/partner-page/terms', { t, version }),
    review: (t: string) => call<ReviewView>('GET', `/review${q(t)}`),
    reviewSend: (t: string, rating: number, comment: string) => call<{ message: string }>('POST', '/review', { t, rating, comment })
  };
}
export type ShopApi = ReturnType<typeof createShopApi>;

