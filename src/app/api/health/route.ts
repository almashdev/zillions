import { healthPayload } from '@almash/kit/internal';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// {ok, biz, version, schema, db_schema}: schema below db_schema means the database is ahead and waiting for this deploy;
// schema above db_schema means a migration did not run (the deploy fails). No secrets.
export const dynamic = 'force-dynamic';
export async function GET() {
  let db: string | null = null;
  try { db = String(await call<number>('db_schema')).padStart(4, '0'); } catch { /* reported as not ok */ }
  const p = healthPayload({ slug: env.slug, version: env.version, schema: SCHEMA_MARKER, dbSchema: db ?? '0' });
  return Response.json({ ...p, ok: db !== null && p.ok, db_schema: db }, { status: db === null ? 503 : 200, headers: { 'cache-control': 'no-store' } });
}
