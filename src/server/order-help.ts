import 'server-only';
import { call } from './db';
import { str } from './http';
import type { Product } from '@/types/database';
import { cartSides } from '@/lib/editor/sides';
import { giftPay } from './gift-cards';
import { once } from './uploads';
import { ChangeProblem, customerChange } from './order-change';

// What a buyer can do on their own order page with its link: say the e-Transfer was sent, cancel an order nothing was paid
// on, add the artwork of a line, ask for a change or answer ours, pay with a gift card, and take the items into a new cart. The site's /api/order and the app both call this; the database
// checks every step.
export const ORDER_TOKEN = /^[0-9a-f]{48}$/;
const ID = /^[0-9a-f-]{36}$/;

export interface Again { number: string; left_out: number; items: Array<{ product_id: string; style: string | null; name: string; type: string; color: string; sizes: Record<string, number>; quantity: number; print_method: string; locations: string[];
  specs: Record<string, unknown>; unit_cents: number; garment_unit_cents: number; decoration_unit_cents: number; setup_cents: number; line_total_cents: number; design_key: string | null; render_key: string | null }> }

/** The choices of a line without what the order added for its pictures: the cart keeps those beside the choices. */
const plain = (specs: Record<string, unknown>) => { const s = { ...specs }; delete s.sides; delete s.setup_done; delete s.new_artwork; delete s.color_hex; delete s.product_type; return s; };

export async function orderDo(what: string, b: Record<string, unknown>, key: string | null = null): Promise<{ ok: boolean; message?: string; items?: unknown[]; left_out?: number }> {
  const token = str(b.token, 64) ?? '';
  if (!ORDER_TOKEN.test(token)) return { ok: false, message: 'This order could not be found. Open it again from your email.' };
  if (what === 'sent') { await call('order_etransfer_sent', token, str(b.answer, 60)); return { ok: true, message: 'Thank you. We accept it by hand and then email your receipt.' }; }
  if (what === 'cancel') { await call('order_cancel_unpaid', token); return { ok: true, message: 'Your order is cancelled. Nothing was charged.' }; }
  if (what === 'change') {
    try { return await customerChange(token, b); } catch (e) { if (e instanceof ChangeProblem) return { ok: false, message: e.message }; throw e; }
  }
  if (what === 'gift') return giftPay(token, str(b.code, 60) ?? '');
  if (what === 'artwork') {
    const item = str(b.item, 40) ?? '', url = str(b.url, 300) ?? '';
    if (!ID.test(item) || !url.startsWith('/files/')) return { ok: false, message: 'Upload the file again.' };
    // sent in the background: a second try after a lost answer adds no second line and no second alert
    return once(`order:${item}`, 'order-artwork', key, async () => { await call('order_artwork_add', token, item, url.slice(7), str(b.name, 200) ?? ''); return { ok: true as const, message: 'We have your artwork.' }; });
  }
  if (what === 'again') {
    const r = await call<Again | null>('order_again', token);
    // a colour we no longer sell would stop the whole cart from being priced: it is left out and counted
    const sold = await Promise.all((r?.items ?? []).map(async (i) => !!(await call<{ product: Product } | null>('product_get', i.product_id))?.product.variants.some((v) => v.color === i.color)));
    const items = (r?.items ?? []).filter((_, n) => sold[n]);
    if (!r || items.length === 0) return { ok: false, message: 'These items cannot be put in the cart. Ask us for a quote and we will set it up.' };
    return { ok: true, left_out: r.left_out + r.items.length - items.length, items: items.map((i) => ({ productId: i.product_id, sanmarStyle: i.style, productName: i.name, productType: i.type, color: i.color, sizeBreakdown: i.sizes, quantity: i.quantity,
      printMethod: i.print_method, locations: i.locations, specs: { print_size: 'medium', ...plain(i.specs) }, garmentUnitPrice: i.garment_unit_cents / 100, decorationPricePerPiece: i.decoration_unit_cents / 100, setupFees: i.setup_cents / 100, sizeExtra: Number(i.specs?.size_extra_cents ?? 0) / 100,
      unitPrice: i.unit_cents / 100, lineTotal: i.line_total_cents / 100, speedTier: i.specs.speed_tier ?? 'standard', designFileUrl: i.design_key ? `/files/${i.design_key}` : null, canvasRenderUrl: i.render_key && !i.specs.new_artwork ? `/files/${i.render_key}` : null,
      // every file goes along; the pictures of a design that new artwork replaced do not
      sides: cartSides(i.specs).map((s) => (i.specs.new_artwork ? { ...s, render: null } : s)), ...(typeof i.specs.color_hex === 'string' ? { colorHex: i.specs.color_hex } : {}) })) };
  }
  return { ok: false, message: 'That is not something this order can do.' };
}
