import 'server-only';
import type { BrandChat, ChatTool } from '@almash/kit/chat';
import { call } from '@/server/db';
import { faqItems } from '@/features/site/faq';
import { PRODUCT_TYPES, METHOD_LABEL } from '@/lib/site-seo';
import { money, priceAt, shippingFacts, speedDays } from '@/lib/seo-pages';
import type { PrintMethod } from '@/types/database';
import { HOLD } from './topics';

// The Zillions live chat assistant (kit chat): what it may say, the tools that read the same pricing the checkout uses,
// and the lead it can start. It never computes a price itself and never promises a date. A person takes anything else.
const cents = (d: number) => Math.round(d * 100);
const METHODS = Object.keys(METHOD_LABEL) as PrintMethod[];

export const estimateTool: ChatTool = {
  description: 'Price of a custom order from the live pricing. args: {"product": one of ' + PRODUCT_TYPES.map((p) => p.type).join(', ') + ', "method": screen_print | embroidery | dtf | dtg, "quantity": whole number}. Uses one ink colour or a 5,000 stitch logo, one front location, standard speed.',
  async run(a) {
    const type = String(a.product ?? '');
    const method = String(a.method ?? '') as PrintMethod;
    const qty = Number(a.quantity);
    const p = PRODUCT_TYPES.find((x) => x.type === type);
    if (!p) return { ok: false, note: `Unknown product. Choose one of: ${PRODUCT_TYPES.map((x) => x.type).join(', ')}.` };
    if (!METHODS.includes(method) || !p.methods.includes(method)) return { ok: false, note: `${p.plural} can be decorated with: ${p.methods.map((m) => METHOD_LABEL[m]).join(', ')}.` };
    if (!Number.isInteger(qty) || qty < 1 || qty > 10_000) return { ok: false, note: 'The quantity must be a whole number from 1 to 10,000.' };
    const r = priceAt(type, method, qty);
    const values = { each_cents: cents(r.perPieceAllIn), total_cents: cents(r.total), setup_cents: cents(r.setup) };
    return { ok: true, values, note: `${qty} ${p.plural} with ${METHOD_LABEL[method]}: about ${money(r.perPieceAllIn)} each, ${money(r.total)} in total before tax and shipping${r.setup > 0 ? `, which includes a one-time setup of ${money(r.setup)}` : ''}. A person confirms the final quote.` };
  }
};

export const zillionsChat: BrandChat = {
  brand: 'Zillions',
  about: 'the assistant in the live chat of zillions.ink, a custom merch company in Ontario, Canada that screen prints, embroiders, and prints DTF and DTG on T-shirts, hoodies, hats, totes and more, and ships across Canada.',
  facts() {
    const ship = shippingFacts();
    const speeds = speedDays().map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days`).join('; ');
    return [
      `Products: ${PRODUCT_TYPES.map((p) => p.plural).join(', ')}.`,
      `Methods: ${METHODS.map((m) => METHOD_LABEL[m]).join(', ')}.`,
      `Shipping in Canada is ${money(ship.flat)} flat per order and free from ${money(ship.freeFrom)}. Expected delivery, counted from the day of the order: ${speeds}.`,
      'There is no minimum order. A digital proof is sent before anything is printed, and the order is printed after the customer approves it.',
      'Cancelling is free until the proof is approved. A misprint or damage on our side is reprinted or refunded when reported within 14 days with a photo.',
      'Payment is in Canadian dollars. Prices come from the estimate tool; a person confirms a quote within one business day.',
      ...faqItems().map((q) => `Q: ${q.question} A: ${q.answer}`)
    ].join('\n');
  },
  allowed() {
    const ship = shippingFacts();
    return { cents: [cents(ship.flat), cents(ship.freeFrom)], percents: [] };
  },
  neverSay: ['discount', 'promo code', 'guarantee a delivery date'],
  // Instant reply (REQ-103): a damage, misprint or payment question reads a fixed answer at once, then a person replies.
  hold: HOLD,
  tools: { estimate: estimateTool },
  async lead(a) {
    const name = String(a.name ?? '').trim(), email = String(a.email ?? '').trim(), phone = String(a.phone ?? '').trim();
    if (!name) return { ok: false, missing: 'full name' };
    if (!email && !phone) return { ok: false, missing: 'an email or a phone number' };
    const r = await call<{ ok: boolean; missing?: string[]; id?: string }>('lead_create', { kind: 'quote', name: name.slice(0, 120), email: email.slice(0, 200) || undefined, phone: phone.slice(0, 40) || undefined,
      message: String(a.note ?? 'Started in live chat').slice(0, 400), detail: {}, path: '/chat', source: 'live_chat', marketing: false });
    return r.ok ? { ok: true, reference: r.id ?? 'your request' } : { ok: false, missing: (r.missing ?? ['your details']).join(', ') };
  },
  leadThanks: (name, ref) => `Thank you${name ? `, ${name.split(' ')[0]}` : ''}. Your request is with our team (reference ${ref.slice(0, 8)}). A person replies within one business day.`
};
