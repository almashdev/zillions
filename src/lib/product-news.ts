import { METHOD_LABEL } from './site-seo.ts';

// New products (0243): one email an Admin sends to customers who agreed to news. The words the page, the app and the email share.
export interface NewProduct { id: string; slug: string; name: string; brand: string | null; methods: string[]; colours: number; photo: string | null }
export interface ProductNews { ready: NewProduct[]; ready_all: number; people: number; address_ok: boolean; stops_ok: boolean; runs: Array<{ id: string; at: string; by: string; products: number; people: number; waiting: number }> }

export const NEWS_MAX = 12;
/** The app asks in one sheet: reading the email comes first. */
export const NEWS_WAYS = [['look', 'Show me the email first'], ['send', 'Send the email'], ['skip', 'Set them aside, no email']] as const;
export const NEWS_PURPOSE = 'Products that went live and nobody was told about. Choose them, read the email, then send it to customers who agreed to news and offers.';
export const NEWS_STOPS = 'The list of people who texted STOP is not up to date yet, so nothing can be sent now. It is read again every hour.';
export const NEWS_NONE = 'No new products to tell. One stands here once it is live in the catalogue with a photo, a price and a way to print it.';
const people = (n: number) => `${n.toLocaleString('en-CA')} ${n === 1 ? 'person' : 'people'}`;
export const newsPeople = (d: ProductNews): string => (d.people === 0 ? 'Nobody has agreed to news and offers yet.' : `${people(d.people)} agreed to news and offers.`);
export const newsAsk = (products: number, n: number): string => `Send ${products === 1 ? 'this product' : `these ${products} products`} to ${people(n)} now? It cannot be called back.`;
export const newsRun = (r: ProductNews['runs'][number]): string => `${r.products} ${r.products === 1 ? 'product' : 'products'} to ${people(r.people)}, by ${r.by}${r.waiting ? `. ${r.waiting.toLocaleString('en-CA')} still to go` : ''}`;
/** "Screen printing or embroidery, in 12 colours" */
export function newProductLine(p: { methods?: unknown; colours?: unknown }): string {
  const ways = (Array.isArray(p.methods) ? p.methods : []).map((m) => METHOD_LABEL[String(m)]).filter((m): m is string => !!m), n = Number(p.colours) || 0;
  const how = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways.at(-1)}` : (ways[0] ?? 'custom printing');
  return `${how[0]!.toUpperCase()}${how.slice(1)}${n > 1 ? `, in ${n} colours` : ''}`;
}
