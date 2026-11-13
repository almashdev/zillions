import { call } from '@/server/db';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';
import { TOKEN } from '@/server/quotes';
import { allowed } from '@/server/session';

// The customer declines an open quote, with an optional reason for Sales.
export async function POST(req: Request) {
  if (!(await allowed('quote_decline', 10, '10 minutes'))) return tooMany();
  const b = await body(req, 4000);
  const token = str(b?.token, 64) ?? '';
  if (!b || !TOKEN.test(token)) return refuse('This quote could not be read. Reload the page.');
  try {
    const r = await call<{ ok: boolean; message?: string }>('quote_decline', token, str(b.reason, 1000) ?? null);
    return json(r, r.ok ? 200 : 409);
  } catch (e) { return dbRefusal(e); }
}
