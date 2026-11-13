import { call } from '@/server/db';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';
import { TOKEN } from '@/server/quotes';
import { allowed } from '@/server/session';

// Shipping, tax and the total of an open quote for a province (the same function the order uses).
export async function POST(req: Request) {
  if (!(await allowed('quote_totals', 60, '10 minutes'))) return tooMany();
  const b = await body(req, 2000);
  const token = str(b?.token, 64) ?? '', province = (str(b?.province, 2) ?? '').toUpperCase();
  if (!TOKEN.test(token) || !/^[A-Z]{2}$/.test(province)) return refuse('This quote could not be read. Reload the page.');
  try {
    const totals = await call<Record<string, number> | null>('quote_totals', token, province);
    return totals ? json({ ok: true, totals }) : refuse('This quote is no longer open.', 409);
  } catch (e) { return dbRefusal(e); }
}
