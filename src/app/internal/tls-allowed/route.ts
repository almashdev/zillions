import { tenantForHost, tenantMap } from '@/server/tenant';

// Caddy asks this before it gets a certificate for a host name (on-demand TLS): only hosts that are a storefront
// (the root domain, a storefront subdomain or a paid custom domain) get one. Reached on the private network only.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (req.headers.get('cf-connecting-ip')) return new Response('Not found', { status: 404 });
  const domain = (new URL(req.url).searchParams.get('domain') ?? '').toLowerCase();
  const ok = /^[a-z0-9.-]{3,253}$/.test(domain) && tenantForHost(domain, await tenantMap()) !== null;
  return new Response(ok ? 'ok' : 'no', { status: ok ? 200 : 404 });
}
