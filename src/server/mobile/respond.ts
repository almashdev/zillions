import 'server-only';
import type { MobileAnswer } from '@/features/mobile/contract';
import { MOBILE_API_VERSION } from '@/features/mobile/contract';

// The answer helpers of the native app's API, shared by server/mobile.ts and the handler files under server/mobile/.
export const H = { 'cache-control': 'no-store', 'x-zillions-mobile-api': String(MOBILE_API_VERSION) };
export const json = <T,>(a: MobileAnswer<T>, status = 200) => Response.json(a, { status, headers: H });
export const ok = <T,>(data: T) => json({ ok: true, data });
export const fail = (code: Extract<MobileAnswer<never>, { ok: false }>['code'], error: string, status: number) => json({ ok: false, code, error }, status);

/** The body as text, at most `max` bytes (default 16 KB). */
export async function readRaw(req: Request, max = 16 * 1024): Promise<string> {
  if (Number(req.headers.get('content-length') ?? '0') > max) throw new RangeError('too big');
  const t = await req.text();
  if (t.length > max) throw new RangeError('too big');
  return t;
}
/** A JSON body, at most `max` bytes (default 16 KB). */
export async function readBody(req: Request, max = 16 * 1024): Promise<unknown> {
  const t = await readRaw(req, max);
  return t ? JSON.parse(t) : {};
}
