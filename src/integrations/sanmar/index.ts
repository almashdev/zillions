import { parseBulk, toCatalogue } from './parse';

// SanMar Canada daily sync (REQ-029). The kit-style seam: a client that reads the feed, a fake for tests, and the run
// that hands the rows to the database functions of migration 0070. The login is only ever read from the server's environment.

export interface SanmarConfig { id: string; password: string; url: string }
export const BULK_URL = 'https://edi.atc-apparel.com/bulk-data/BulkDataService.php';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const bulkRequest = (c: SanmarConfig) =>
  `<Envelope xmlns="http://schemas.xmlsoap.org/soap/envelope/"><Body><GetBulkDataRequest xmlns="https://edi.atc-apparel.com/bulk-data/"><wsVersion>1.0.0</wsVersion><id>${esc(c.id)}</id><password>${esc(c.password)}</password></GetBulkDataRequest></Body></Envelope>`;

/** The whole feed as XML. One call a day is all SanMar allows; the answer is large, so the wait is long. */
export async function fetchBulk(c: SanmarConfig, f: typeof fetch = fetch): Promise<string> {
  const r = await f(c.url, { method: 'POST', headers: { 'content-type': 'text/xml; charset=utf-8', soapaction: 'getBulkData' }, body: bulkRequest(c), signal: AbortSignal.timeout(10 * 60_000) });
  if (!r.ok) throw new Error(`SanMar answered ${r.status}`);
  return r.text();
}

export interface SanmarDb { call: <T = unknown>(fn: string, ...args: unknown[]) => Promise<T> }
const chunk = <T,>(a: T[], n: number): T[][] => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));

/** One run: the database says whether it is due; any failure is recorded and keeps the last good data. */
export async function syncSanmar(o: { config: SanmarConfig | null; fetchXml?: (c: SanmarConfig) => Promise<string>; db?: SanmarDb; now?: Date }): Promise<{ status: 'off' | 'not_due' | 'ok' | 'error'; detail?: unknown }> {
  if (!o.config) return { status: 'off' };
  const db: SanmarDb = o.db ?? { call: (async (fn: string, ...a: unknown[]) => (await import('@/server/db')).call(fn as never, ...(a as never[]))) as SanmarDb['call'] };
  const begin = await db.call<{ due: boolean }>('sanmar_begin');
  if (!begin.due) return { status: 'not_due' };
  try {
    const xml = await (o.fetchXml ?? ((c) => fetchBulk(c)))(o.config);
    const { parts, code, message } = parseBulk(xml);
    if (code >= 100 && code !== 200) throw new Error(`SanMar message ${code}: ${message}`.slice(0, 280));
    const cat = toCatalogue(parts, o.now ?? new Date());
    if (cat.skus.length === 0) throw new Error('The feed had no usable parts.');
    for (const rows of chunk(cat.skus, 5000)) await db.call('sanmar_skus', rows);
    const held: unknown[] = [];
    for (const rows of chunk(cat.products, 1000)) held.push(...((await db.call<{ held: unknown[] }>('sanmar_products', rows)).held));
    await db.call('sanmar_finish', { ok: true, styles: cat.styles, held });
    return { status: 'ok', detail: { parts: parts.length, styles: cat.styles.length, held: held.length } };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await db.call('sanmar_finish', { ok: false, error: error.replace(/[\r\n]+/g, ' ').slice(0, 280) });
    return { status: 'error', detail: error };
  }
}
