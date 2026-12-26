import 'server-only';
import { browseWords, matching, type BrandChat, type ChatTool, type Faq } from '@almash/kit/chat';
import { call } from '@/server/db';
import { siteData } from '@/server/settings';
import { faqItems } from '@/features/site/faq';
import { PRODUCT_TYPES, METHOD_LABEL } from '@/lib/site-seo';
import { fromPrice, money, priceAt, shippingFacts, speedDays } from '@/lib/seo-pages';
import { BIG_SIZE_EXTRA, RUSH_MINIMUM_SURCHARGE, SPEED_MULTIPLIERS } from '@/lib/pricing/matrices';
import type { PrintMethod } from '@/types/database';
import { priceAnswer, productWords } from './price';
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

// The visitor's words for the entries of the site's FAQ (src/features/site/faq.ts), by the question they answer. A short message about
// exactly one of them gets that entry's answer, also while the chat waits for a person.
const ASKED: Array<[question: string, test: RegExp]> = [
  ['Is there a minimum order?', /\b(minimum|min order|moq|just one|single (piece|shirt|item))\b/],
  ['Which decoration method should I choose?', /\b(which|what|best) (decoration |print(ing)? )?method\b/],
  ['How long does an order take?', /\b(how (long|fast|soon)|turnaround|production time|lead time)\b/],
  ['How much is shipping?', /\b(shipping|delivery) (cost|fee|price|rate)s?\b|\bhow much (is|for|does) (the )?(shipping|delivery)\b|\bfree shipping\b/],
  ['Will I see a proof before you print?', /\b(proof|mock-?up)\b/],
  ['What artwork files work best?', /\b(file (type|format)s?|vector|dpi|(what|which) (artwork |kind of )?files?)\b/],
  ['Can I change or cancel my order?', /\bcancel(l?ing|lation)?\b/],
  ['Do you do rush orders?', /\brush\b/]
];
const faqs = (): Faq[] => faqItems().flatMap((q) => ASKED.filter(([question]) => question === q.question).map(([topic, test]) => ({ topic, test, reply: () => q.answer })));

export const zillionsChat: BrandChat = {
  brand: 'Zillions',
  about: 'the assistant in the live chat of zillions.ink, a custom merch company in Toronto, Ontario that screen prints, embroiders, and prints DTF and DTG on T-shirts, hoodies, hats, totes and more, and ships across Canada.',
  facts() {
    const ship = shippingFacts();
    const speeds = speedDays().map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days`).join('; ');
    return [
      `Products: ${PRODUCT_TYPES.map((p) => p.plural).join(', ')}.`,
      `Methods: ${METHODS.map((m) => METHOD_LABEL[m]).join(', ')}.`,
      `Shipping in Canada is ${money(ship.flat)} flat per order and free from ${money(ship.freeFrom)}. Expected delivery, counted from the day of the order: ${speeds}.`,
      `Sizes 2XL and larger add ${money(BIG_SIZE_EXTRA)} a piece.`,
      'There is no minimum order. A digital proof is sent before anything is printed, and the order is printed after the customer approves it.',
      'Cancelling is free until the proof is approved. A misprint or damage on our side is reprinted or refunded when reported within 14 days with a photo.',
      'Payment is in Canadian dollars. Prices come from the estimate tool; a person confirms a quote within one business day.',
      ...faqItems().map((q) => `Q: ${q.question} A: ${q.answer}`)
    ].join('\n');
  },
  allowed() {
    const ship = shippingFacts();
    return { cents: [cents(ship.flat), cents(ship.freeFrom), cents(RUSH_MINIMUM_SURCHARGE), cents(BIG_SIZE_EXTRA)], percents: [Math.round((SPEED_MULTIPLIERS.rush! - 1) * 100)] };
  },
  neverSay: ['discount', 'promo code', 'guarantee a delivery date'],
  // Instant reply (REQ-103): a damage, misprint or payment question reads a fixed answer at once, then a person replies.
  hold: HOLD,
  faqs: faqs(),
  // the products as cards, with the same "from" price their pages show (REQ-136)
  async items({ text, passed }) {
    if (/\b(how much|price|pricing|costs?|quote|estimate|rates?|charge)\b/i.test(text) && /\d/.test(text)) {
      await siteData();   // the prices an Admin set
      const p = priceAnswer(text);
      if (p) return { cards: [], choices: ['Do you do rush orders?', 'Will I see a proof before you print?'], reply: p.reply, cents: p.cents };
    }
    if (/\b(ship\w*|deliver\w*|rush|how fast|methods?|minimum|turnaround|artwork|sizes?)\b/i.test(text)) return null;   // the FAQ and the price tool answer these
    const words = browseWords(text)?.filter((w) => !['print', 'printing', 'printed', 'make', 'custom', 'customize', 'embroider', 'decorate', 'merch', 'logo'].includes(w));
    if (!words) return null;
    await siteData();   // the prices an Admin set, as the product page reads them
    const cards = (words.length ? matching(PRODUCT_TYPES, words, productWords) : PRODUCT_TYPES)
      .map((p) => ({ id: p.slug, name: `Custom ${p.plural}`, meta: p.methods.map((m) => METHOD_LABEL[m]).join(', '), price: `From ${money(fromPrice(p, 50).perPiece)} a piece at 50`, href: `/custom/${p.slug}`, photo: `/garment/${p.type}.front.1f2937.svg` }));
    const left = cards.filter((c) => !passed.includes(c.id));
    return cards.length ? { cards: left.length ? left : cards, reply: 'We make these. View shows all prices, or ask about one for a quote.' } : null;
  },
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
