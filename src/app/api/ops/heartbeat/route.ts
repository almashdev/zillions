import { timingSafeEqual } from 'node:crypto';
import { call } from '@/server/db';
import { env } from '@/server/env';

// The server's own scripts report here (infra/backup.sh, restore-test.sh, watchdog.sh) with the tick secret:
// { name, ok, detail }. The tick's ops_watch turns a missing or failed report into a staff alert. Fails closed.
export const dynamic = 'force-dynamic';
const NAMES = ['backup', 'backup_offsite', 'restore_test', 'disk', 'deploy', 'watchdog'];
export async function POST(req: Request) {
  const given = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
  const want = Buffer.from(env.tickSecret ?? '');
  if (want.length < 16 || given.length !== want.length || !timingSafeEqual(given, want)) return new Response('Not found', { status: 404 });
  let b: { name?: unknown; ok?: unknown; detail?: unknown };
  try { const t = await req.text(); if (t.length > 4000) return new Response('Too large', { status: 413 }); b = JSON.parse(t) as typeof b; } catch { return new Response('Bad request', { status: 400 }); }
  if (typeof b.name !== 'string' || !NAMES.includes(b.name) || typeof b.ok !== 'boolean') return new Response('Bad request', { status: 400 });
  const detail = b.detail && typeof b.detail === 'object' && !Array.isArray(b.detail) ? (b.detail as Record<string, unknown>) : {};
  await call('ops_heartbeat', b.name, b.ok, detail);
  return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } });
}
