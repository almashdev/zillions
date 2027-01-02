// The shop routes of the native app's API (/api/m/v1): catalogue, designer price, cart, checkout, payment and every
// link page (order, quote, purchase order, proof, partner, review, notifications, unsubscribe). Pure code, no server
// import, so the contract test and the app can read it. contract.ts spreads COMMERCE_ROUTES into MOBILE_ROUTES.
//
// These routes are public: the person is the holder of a link token, or a shopper with a cart. A token comes in the
// query (`?t=`) on reads and in the body (`t`) on writes, never in the path, because some tokens use `_` which the
// path matcher does not allow. Each route has its own per-address limit (checklist 5); the same token checks as the
// site pages run in the handlers (src/server/mobile/commerce.ts).
import type { MobileRoute } from './contract';

export const COMMERCE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/shop/products', auth: 'public', perMinute: 60, what: 'Catalogue: ?type=&method=&q=&page= (the site\'s /catalog)' },
  { method: 'GET', path: '/shop/products/:id', auth: 'public', perMinute: 60, what: 'One product with its print areas (the site\'s /product/[id])' },
  { method: 'GET', path: '/shop/upsell', auth: 'public', perMinute: 30, what: 'Other products the design can go on: ?exclude=' },
  { method: 'POST', path: '/shop/price', auth: 'public', perMinute: 120, what: 'Live price of one designed line, from the same pricing code as the site\'s editor' },
  { method: 'POST', path: '/shop/tool', auth: 'public', perMinute: 120, what: 'What a tool of the site answers: { tool: price | picker | live } and the choices (src/lib/tool-answers.ts)' },
  { method: 'POST', path: '/shop/upload', auth: 'public', perMinute: 8, what: 'Artwork or a proof render (multipart file)' },
  { method: 'POST', path: '/shop/cart', auth: 'public', perMinute: 60, what: 'The cart priced again on the server, with shipping' },
  { method: 'GET', path: '/shop/checkout', auth: 'public', perMinute: 30, what: 'Provinces and how payment works today' },
  { method: 'POST', path: '/shop/totals', auth: 'public', perMinute: 60, what: 'Checkout totals for a province and a promo code' },
  { method: 'POST', path: '/shop/checkout', auth: 'public', perMinute: 6, what: 'Create the order from the cart' },
  { method: 'GET', path: '/shop/order', auth: 'public', perMinute: 60, what: 'An order by its link token (the site\'s /order/[token])' },
  { method: 'POST', path: '/shop/order/card', auth: 'public', perMinute: 10, what: 'Start the card payment of an order: the provider\'s session for its own native sheet' },
  { method: 'POST', path: '/shop/order/settle', auth: 'public', perMinute: 10, what: 'After the card sheet: the server reads the payment again and settles the order' },
  { method: 'POST', path: '/shop/order/test-pay', auth: 'public', perMinute: 10, what: 'Test builds only (PAYMENTS_FAKE): pay or decline an order' },
  { method: 'POST', path: '/shop/order/proof', auth: 'public', perMinute: 10, what: 'A fresh sign link for the open proof of an order' },
  { method: 'POST', path: '/shop/order/do', auth: 'public', perMinute: 10, what: 'The buyer\'s own steps on an order link: sent, cancel, artwork, again, change, gift' },
  { method: 'GET', path: '/shop/invoice', auth: 'public', perMinute: 30, what: 'An invoice without an order by its link token (the site\'s /invoice/[token])' },
  { method: 'GET', path: '/shop/gift-cards', auth: 'public', perMinute: 30, what: 'Gift cards on sale, or the page of one that was asked for: ?t= (the site\'s /gift-cards pages)' },
  { method: 'POST', path: '/shop/gift-cards', auth: 'public', perMinute: 10, what: 'Ask for a gift card, say its e-Transfer was sent, or see what is left on one' },
  { method: 'POST', path: '/shop/sizes', auth: 'public', perMinute: 60, what: 'Team size lists: make, view, answer, manage, close, open, last_day, remove, add, use (the site\'s /sizes pages)' },
  { method: 'POST', path: '/shop/cart-link', auth: 'public', perMinute: 5, what: 'A link that holds the cart, to keep or to send for approval' },
  { method: 'GET', path: '/shop/cart-link', auth: 'public', perMinute: 30, what: 'A shared cart by its link, priced today (the site\'s /cart/shared/[token])' },
  { method: 'POST', path: '/shop/cart-link/decide', auth: 'public', perMinute: 6, what: 'Approve a shared cart, or ask for a change' },
  { method: 'GET', path: '/shop/quote-form', auth: 'public', perMinute: 30, what: 'Quote form lists and a bundle pre-fill: ?bundle=' },
  { method: 'POST', path: '/shop/estimate', auth: 'public', perMinute: 60, what: 'Price range of each quote item' },
  { method: 'POST', path: '/shop/chat', auth: 'public', perMinute: 120, what: 'The live chat of a visitor: open, hello, poll, typing, taste, send, contact, person (the site\'s /api/chat)' },
  { method: 'GET', path: '/shop/contact', auth: 'public', perMinute: 30, what: 'The contact email and phone of the contact page' },
  { method: 'POST', path: '/shop/lead', auth: 'public', perMinute: 3, what: 'Contact message, quote request, print shop or partner application' },
  { method: 'POST', path: '/shop/typed', auth: 'public', perMinute: 10, what: 'A contact typed into a form that was not sent yet (op typed), or the form went through (op sent)' },
  { method: 'GET', path: '/careers', auth: 'public', perMinute: 30, what: 'Open Zillions roles from the Almash feed' },
  { method: 'POST', path: '/careers/apply', auth: 'public', perMinute: 5, what: 'Apply for an open Zillions role: the same form as almash.ca, sent to the Almash hub (5 an hour per address)' },
  { method: 'POST', path: '/unsubscribe', auth: 'public', perMinute: 10, what: 'One click from a marketing email: withdraw consent' },
  { method: 'GET', path: '/notify-link', auth: 'public', perMinute: 30, what: 'Notification choices of an email link' },
  { method: 'POST', path: '/notify-link', auth: 'public', perMinute: 10, what: 'Save the choices of an email link' },
  { method: 'GET', path: '/quote-link', auth: 'public', perMinute: 30, what: 'A staff quote by its link token (the site\'s /q/[token])' },
  { method: 'POST', path: '/quote-link/totals', auth: 'public', perMinute: 30, what: 'Shipping, tax and total of an open quote for a province' },
  { method: 'POST', path: '/quote-link/approve', auth: 'public', perMinute: 6, what: 'Approve a quote with a shipping address; the order waits for payment' },
  { method: 'POST', path: '/quote-link/decline', auth: 'public', perMinute: 6, what: 'Decline a quote with a reason' },
  { method: 'POST', path: '/quote-link/again', auth: 'public', perMinute: 5, what: 'Ask for a closed quote again: one To do for the person who made it' },
  { method: 'GET', path: '/purchase-order', auth: 'public', perMinute: 30, what: 'A purchase order by its link (the site\'s /po/[token])' },
  { method: 'POST', path: '/purchase-order', auth: 'public', perMinute: 10, what: 'The provider confirms, ships or reports a problem' },
  { method: 'GET', path: '/proof', auth: 'public', perMinute: 30, what: 'A proof approval by its sign link (the site\'s /sign/[token])' },
  { method: 'POST', path: '/proof/sign', auth: 'public', perMinute: 6, what: 'Approve the proof by typing a name' },
  { method: 'POST', path: '/proof/changes', auth: 'public', perMinute: 5, what: 'Ask for changes to the proof' },
  { method: 'GET', path: '/partner-page', auth: 'public', perMinute: 30, what: 'A referral partner\'s page by its private key (the site\'s /partner/[token])' },
  { method: 'POST', path: '/partner-page/terms', auth: 'public', perMinute: 10, what: 'A partner agrees to the updated terms' },
  { method: 'GET', path: '/review', auth: 'public', perMinute: 30, what: 'The review of a delivered order by its link' },
  { method: 'POST', path: '/review', auth: 'public', perMinute: 6, what: 'Send the star rating and comment' }
] as const;

/** The token shapes of the site pages: one place, one regex each (no backtracking: one class, one bound). */
export const TOKEN_KINDS = {
  order: /^[0-9a-f]{48}$/, cart: /^[0-9a-f]{48}$/, quote: /^[0-9a-f]{48}$/, po: /^[0-9a-f]{48}$/, review: /^[0-9a-f]{48}$/, unsubscribe: /^[0-9a-f]{48}$/,
  notify: /^[0-9a-f]{64}$/, sign: /^[A-Za-z0-9_-]{20,64}$/, partner: /^[A-Za-z0-9_-]{20,100}$/
} as const;
export type TokenKind = keyof typeof TOKEN_KINDS;
/** A link token of that kind, or null (anything else is never looked up). */
export function readToken(kind: TokenKind, v: unknown): string | null {
  return typeof v === 'string' && TOKEN_KINDS[kind].test(v) ? v : null;
}

/** A product reference: the slug or the id, as the site's product page takes it. */
export const PRODUCT_REF = /^[a-z0-9-]{2,80}$/;

/** The catalogue query as the site's page reads it: type and method only from the lists, q cut to 60, page at least 1. */
export function readCatalogQuery(sp: URLSearchParams, types: readonly string[], methods: readonly string[]): { type: string; method: string; q: string; page: number } {
  const type = sp.get('type') ?? '', method = sp.get('method') ?? '';
  return { type: types.includes(type) ? type : '', method: methods.includes(method) ? method : '', q: (sp.get('q') ?? '').slice(0, 60), page: Math.min(500, Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1)) };
}

/** The PO step the provider took, the only three the site's action accepts. */
export const PO_STEPS = ['confirm', 'shipped', 'problem'] as const;
export const isPoStep = (v: unknown): v is (typeof PO_STEPS)[number] => typeof v === 'string' && (PO_STEPS as readonly string[]).includes(v);

/** Pay modes of an order, in the words of the app: what the screen shows. A paid order whose price went up owes money again. */
export type PayMode = 'card' | 'etransfer' | 'test' | 'paid' | 'closed';
export function payMode(o: { status: string; owed_cents: number }, provider: 'airwallex' | 'fake' | 'off' | string): PayMode {
  if (o.status === 'cancelled' || o.status === 'refunded') return 'closed';
  if (o.owed_cents <= 0) return 'paid';
  return provider === 'airwallex' ? 'card' : provider === 'fake' ? 'test' : 'etransfer';
}
