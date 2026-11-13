import { timingSafeEqual } from 'node:crypto';
import { env } from '@/server/env';
import { runTick } from '@/server/tick';

// Called once a minute by the server's scheduler with the shared secret (infra/tick.timer). Fails closed without one.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const given = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  const want = Buffer.from(env.tickSecret ?? '');
  if (want.length < 16 || given.length !== want.length || !timingSafeEqual(given, want)) return new Response('Not found', { status: 404 });
  const only = new URL(req.url).searchParams.get('job');
  const out = await runTick(new Date(), !env.isProduction && only ? only : undefined);
  return Response.json({ ok: out.every((r) => r.ok), jobs: out }, { headers: { 'cache-control': 'no-store' } });
}
