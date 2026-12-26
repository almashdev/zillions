// The answers that stay on the phone, sealed, for when there is no signal (REQ-112, kit native-app/saved): the site's own
// pages, and what a customer or a print shop needs to read on the way. Pure, for the test.
// Never here: pages opened by a link with a key in it, rewards, payouts, statements, the profile and settings forms,
// investors, and every staff and Admin page (other people's details).
export const KEEP: RegExp[] = [
  /^\/screen\?path=(?!%2F(order|q|quote|sign|po|sizes|review|partner|cart|pay|notifications|unsubscribe|investor|account)%2F)(?!.*%3D)[^&]*$/, /^\/shop\/(products|checkout|quote-form|contact)(\/|\?|$)/, /^\/(careers|guide)(\?|$)/,
  /^\/me$/, /^\/orders(\/[^/?]+(\/extras)?)?$/, /^\/updates(\?|$)/, /^\/shop\/home$/, /^\/shop\/jobs\/[^/?]+$/
];
type Part = Record<string, unknown>;
const isPart = (v: unknown): v is Part => !!v && typeof v === 'object' && !Array.isArray(v);
const rows = (v: unknown, f: (x: Part) => Part) => (Array.isArray(v) ? v.map((x) => (isPart(x) ? f(x) : x)) : v);
/** An address with a key in it (an order, a proof, a quote): anyone who holds it opens the page. */
const KEYED = /[?&](t|token)=|^(https?:\/\/[^/]+)?\/(order|q|quote|sign|po|sizes|review|partner|cart|pay|notifications|unsubscribe|investor)\/[^/?]+/;

/** What is still open on an order can change while the phone is away: only the price it was made at stays. */
const order = (o: Part): Part => ({ ...o, token: null, paid_cents: 0, owed_cents: 0, credit_cents: 0 });
/** Every amount in it goes, whatever it is called. */
const noMoney = (v: unknown): unknown => (Array.isArray(v) ? v.map(noMoney) : isPart(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !/_cents$/.test(k)).map(([k, x]) => [k, noMoney(x)])) : v);
/** A job as the shop prints it, without the customer it goes to and without the money. */
const job = (j: Part): Part => ({ ...(noMoney(j) as Part), ship_to: null });
/** An update keeps its title. Words with an amount or a code in them, and a link with a key, are read with a signal. */
const MONEY = /\$\s?\d|\bcode\b|\bat checkout\b/i;
const update = (r: Part): Part => ({ ...r, ...(typeof r.link === 'string' && KEYED.test(r.link) ? { link: null } : {}), ...(typeof r.body === 'string' && MONEY.test(r.body) ? { body: null } : {}), ...(typeof r.title === 'string' ? { title: r.title.replace(/\$\s?\d[\d,.]*\d|\$\s?\d/g, 'the amount') } : {}) });

/** What is written to the phone for one answer (the text the kit is about to seal). */
export function forPhone(text: string): string {
  const copy = JSON.parse(text) as { url?: string; body?: { data?: unknown } };
  const url = copy.url ?? '', d = copy.body?.data;
  if (!isPart(d)) return text;
  const data = url === '/me' ? { ...d, terms: null, data_checks: [] }
    : url === '/orders' ? { ...d, rows: rows(d.rows, order) }
    : /^\/orders\/[^/]+$/.test(url) ? order(d)
    : url.startsWith('/updates') ? { ...d, rows: rows(d.rows, update) }
    : url === '/shop/home' ? { ...d, home: isPart(d.home) ? { ...d.home, rates: [], payouts: [], jobs: rows(d.home.jobs, job) } : d.home }
    : url.startsWith('/shop/jobs/') ? job(d) : d;
  return JSON.stringify({ ...copy, body: { ...copy.body, data } });
}
