import { tenantForHost, tenantRows } from '@/server/tenant';

// The server's own-domain router (almash-hosts) asks this before it gets a certificate for a host name and sends its
// visitors here: only hosts that are a storefront (the root domain, a storefront subdomain or a paid own domain) are
// taken. 404 means "not ours"; when the list cannot be read the answer is 503, so the router keeps what it knew.
// Reached on the private network only.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  if (req.headers.get('cf-connecting-ip')) return new Response('Not found', { status: 404 });
  const domain = (new URL(req.url).searchParams.get('domain') ?? '').toLowerCase();
  if (!/^[a-z0-9.-]{3,253}$/.test(domain)) return new Response('no', { status: 404 });
  try {
    const ok = tenantForHost(domain, await tenantRows()) !== null;
    return new Response(ok ? 'ok' : 'no', { status: ok ? 200 : 404 });
  } catch { return new Response('try again', { status: 503 }); }
}
