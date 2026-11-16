import { timingSafeEqual } from 'node:crypto';
import { call } from '@/server/db';
import { env } from '@/server/env';

// The fee check of last month and this month (app.fee_audit_report), read by the deploy with the tick secret and
// printed as one annotation (scripts/deploy/fee-audit.sh). References only, never a name. Fails closed.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const given = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  const want = Buffer.from(env.tickSecret ?? '');
  if (want.length < 16 || given.length !== want.length || !timingSafeEqual(given, want)) return new Response('Not found', { status: 404 });
  return Response.json({ ok: true, line: await call<string>('fee_audit_report') }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}
