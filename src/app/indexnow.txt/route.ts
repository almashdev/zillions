import { env } from '@/server/env';
import { setting } from '@/server/settings';
import { validKey } from '@/integrations/indexnow';

// The IndexNow key file. The key is public by design; search engines read it to check a submission came from this site.
// It is made with the database (setting seo.indexnow_key); INDEXNOW_KEY overrides it.
export const dynamic = 'force-dynamic';
export async function GET() {
  const key = env.indexNowKey ?? (await setting<{ indexnow_key?: string }>('seo').catch(() => null))?.indexnow_key;
  if (!validKey(key)) return new Response('Not found', { status: 404 });
  return new Response(key, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-robots-tag': 'noindex' } });
}
