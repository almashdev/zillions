import { runGscSyncNow, type Begin, type GscConfig, type GscSummary } from '@almash/kit/seo';

// Google Search Console: the kit does the reading (seo/gsc-sync.ts); this adapter gives it the keys, the database and,
// for tests, a fake Google. The refresh token lives in the database vault only.
export interface GscDb { begin(pages: string[]): Promise<Begin>; finish(p: Record<string, unknown>): Promise<unknown> }
export const gscConfig = (o: { origin: string; clientId?: string; clientSecret?: string }): GscConfig =>
  ({ keys: o.clientId && o.clientSecret ? { id: o.clientId, secret: o.clientSecret } : null, origin: o.origin, callbackUrl: `${o.origin.replace(/\/$/, '')}/admin/seo/callback`, inspectRoom: 20 });

/** A Google that answers from memory: one property for the host, a few rows, an accepted sitemap, indexed inspections. */
export function fakeGoogle(host: string): typeof fetch {
  const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } });
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('oauth2.googleapis.com/token')) return json({ access_token: 'fake-access-token' });
    if (url.endsWith('/sites')) return json({ siteEntry: [{ siteUrl: `sc-domain:${host.replace(/^www\./, '')}`, permissionLevel: 'siteOwner' }] });
    if (url.includes('/searchAnalytics/query')) {
      const dims = (JSON.parse(String(init?.body ?? '{}')) as { dimensions?: string[] }).dimensions ?? [];
      const page = `https://${host}/catalog`;
      if (dims.length === 0) return json({ rows: [{ clicks: 3, impressions: 120, ctr: 0.025, position: 12 }] });
      if (dims.length === 1) return json({ rows: [{ keys: [page], clicks: 3, impressions: 120, ctr: 0.025, position: 12 }] });
      return json({ rows: [{ keys: [page, 'custom t-shirts'], clicks: 3, impressions: 120, ctr: 0.025, position: 12 }] });
    }
    if (url.includes('/sitemaps/')) return json({});
    if (url.includes('urlInspection')) return json({ inspectionResult: { indexStatusResult: { coverageState: 'Submitted and indexed', verdict: 'PASS' } } });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}

export function syncSearchConsole(o: { config: GscConfig; db: GscDb; pages: string[]; fake?: boolean }): Promise<GscSummary> {
  const host = new URL(o.config.origin).host;
  const config = o.fake ? { ...o.config, keys: { id: 'fake', secret: 'fake' } } : o.config;
  const begin = async () => { const b = await o.db.begin(o.pages); return o.fake && b.due ? { ...b, refresh_token: b.refresh_token ?? 'fake-refresh-token' } : b; };
  return runGscSyncNow(config, { begin, finish: o.db.finish }, o.fake ? fakeGoogle(host) : fetch);
}
