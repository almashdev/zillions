import 'server-only';
import { NextResponse } from 'next/server';
import { verifyTurnstile } from '@almash/kit/security';
import { dbMessage } from './db';
import { env } from './env';
import { clientIp } from '@/lib/client-ip';
import { fromOwnPage } from '@/lib/own-page';

const H = { 'cache-control': 'no-store' };
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: H });
export const refuse = (message: string, status = 400, extra: Record<string, unknown> = {}) => json({ ok: false, message, ...extra }, status);
export const tooMany = () => refuse('Too many tries. Wait a minute and try again.', 429);
export const dbRefusal = (e: unknown) => refuse(dbMessage(e), (e as { code?: string })?.code === '42501' ? 403 : 400);
export async function body(req: Request, maxBytes = 200_000): Promise<Record<string, unknown> | null> {
  try { const t = await req.text(); if (t.length > maxBytes) return null; const v = JSON.parse(t) as unknown; return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null; } catch { return null; }
}
export const str = (v: unknown, max: number): string | undefined => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
export const originOf = (req: Request): string => {
  if (env.isProduction) return env.origin;
  const u = new URL(req.url); const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host;
  return `${req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '')}://${host}`;
};
/** The bot check of public forms: Cloudflare Turnstile. Until its key is on the server, a send passes when it comes from a browser on this
 *  site's own page (fromOwnPage), on top of the hidden field and the rate limit: a missing key never closes the forms to customers. */
export const humanCheck = async (token: unknown, req: Request): Promise<boolean> => {
  if (!env.turnstileSecret) return !env.isProduction || fromOwnPage(req);
  return verifyTurnstile({ secret: env.turnstileSecret, token: typeof token === 'string' ? token : null, ip: clientIp((n) => req.headers.get(n)) });
};
