import { METHOD_LABEL, PRODUCT_TYPES } from '@/lib/site-seo';
import { ASSUMPTION, money, priceAt, type ProductTerm } from '@/lib/seo-pages';
import type { PrintMethod } from '@/types/database';

// "How much are 24 embroidered hats?" (REQ-142): the visitor named how many and what, so the pricing engine answers at once.
const METHOD: Array<[PrintMethod, RegExp]> = [['embroidery', /\bembroid\w*|\bstitch\w*/i], ['screen_print', /\b(screen|silk)[- ]?(print\w*)?\b/i], ['dtf', /\bdtf\b/i], ['dtg', /\bdtg\b/i]];
const COUNT = /(?<![$\d.,-])\b(\d{1,3}(?:,\d{3})+|\d{1,5})\b(?![.,]?\d|\s*(?:%|-?colou?rs?|-?inch\w*|-?(?:business )?days?|-?weeks?|x\b|xl\b|dollars?|cents?|oz\b|cm\b|mm\b|locations?|sides?))/gi;
// a date, a time or a year is no count: "by May 5", "our 2026 reunion"
const DATES = /\b(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}\s+(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\b|\b\d{1,2}\s*(?::\d{2}|[ap]\.?m\b)|\b(19|20)\d\d\b/gi;
const ASKS = /\b(how much|price\w*|pricing|costs?|quote|estimate|rates?|charge)\b/i;
export const productWords = (p: ProductTerm): string => `${p.plural} ${p.singular} ${p.slug} ${p.type.startsWith('hat') ? 'hats caps' : ''} ${p.type === 't-shirt' ? 'tshirts tees' : ''}`;

const singular = (t: string): string[] => (t.match(/[a-z]+/g) ?? []).map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w));

export interface PriceAnswer { reply: string; cents: number[] }
/** Null unless the message asks a price and names one count and one kind of product we make with that method. */
export function priceAnswer(text: string): PriceAnswer | null {
  if (!ASKS.test(text) || text.length > 200) return null;
  const counts = [...text.replace(DATES, ' ').matchAll(COUNT)].map((m) => Number(m[1]!.replace(/,/g, '')));
  const quantity = counts[0];
  if (counts.length !== 1 || !quantity || quantity > 10_000) return null;
  const words = singular(text.toLowerCase().replace(/\bt[- ]?shirts?\b/g, 'tshirts'));
  // the closest products: "snapback hats" is one, "hats" is every kind of hat; "shirts" could be three things, so it is asked for
  const scored = PRODUCT_TYPES.map((p) => { const own = new Set(singular(productWords(p).toLowerCase())); return { p, n: words.filter((w) => own.has(w)).length }; });
  const top = Math.max(...scored.map((s) => s.n)), named = top ? scored.filter((s) => s.n === top).map((s) => s.p) : [];
  if (!named.length || new Set(named.map((p) => p.type.split('-')[0])).size > 1) return null;
  const asked = METHOD.filter(([, re]) => re.test(text)).map(([m]) => m);
  if (asked.length > 1) return null;
  const ways = named.flatMap((p) => p.methods.filter((m) => !asked.length || asked[0] === m).map((method) => ({ p, method, x: priceAt(p.type, method, quantity) }))).sort((a, b) => a.x.total - b.x.total);
  const w = ways[0];
  if (!w) return null;
  const what = quantity === 1 ? w.p.singular : w.p.plural;
  const each = quantity === 1 ? '' : `${money(w.x.perPieceAllIn)} each, `;
  return {
    reply: `${quantity} ${what} with ${METHOD_LABEL[w.method]}: about ${each}${money(w.x.total)} in total before tax and shipping${w.x.setup > 0 ? `, with a one-time setup of ${money(w.x.setup)} included` : ''}. That is for ${ASSUMPTION[w.method]}. The page /custom/${w.p.slug} shows the price for your own design.`,
    cents: [w.x.perPieceAllIn, w.x.total, w.x.setup].map((d) => Math.round(d * 100))
  };
}
