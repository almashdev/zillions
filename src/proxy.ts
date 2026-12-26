import { permissionsPolicy } from '@/lib/permissions-policy';
import { NextResponse, type NextRequest } from 'next/server';
import { EDGE_HEADER, edgeCache } from '@/lib/edge-cache';
import { isRootHost, ZILLIONS_ONLY } from '@/lib/hosts';

// Runs before every page and route: a nonce CSP and the security headers, the cross-site write guard (a POST, PUT, PATCH
// or DELETE from another origin is refused; /internal/, the webhooks and the agents carry their own keys), and the tenant
// headers a client might send are removed (the storefront is decided from the host on the server, src/server/tenant.ts).
const SIGNED = ['/internal/', '/api/webhooks/', '/api/tick', '/api/ops/', '/api/agent'];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // the host the visitor asked for (Caddy sets X-Forwarded-Host; the server may add its own after a comma)
  const reqHost = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0]!.trim();
  const method = req.method.toUpperCase();
  if (pathname.startsWith('/internal/') && req.headers.get('cf-connecting-ip')) return new NextResponse('Not found', { status: 404 });
  // a print shop's store shows only the store: the pages of the Zillions brand and its portals answer 404 there
  if (ZILLIONS_ONLY.test(pathname) && !isRootHost(reqHost, process.env.ROOT_DOMAIN ?? 'zillions.ink')) {
    return new NextResponse('Not found', { status: 404, headers: { 'x-robots-tag': 'noindex' } });
  }
  if (!SIGNED.some((p) => pathname.startsWith(p)) && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req.headers.get('origin');
    const site = req.headers.get('sec-fetch-site');
    const host = reqHost;
    const sameOrigin = origin ? (() => { try { return new URL(origin).host === host; } catch { return false; } })() : site === 'same-origin' || site === null;
    if (!sameOrigin || (site && site !== 'same-origin' && site !== 'none')) return new NextResponse('This form was sent from another website, so it was not accepted. Open the site and try again.', { status: 403 });
  }
  // customer account pages and the print shop portal need the customer session: no session cookie at all is a real
  // 307 to sign-in here (the account and shop layouts check the session itself, above their skeletons' boundaries)
  if (/^\/(account|shop)(\/|$)/.test(pathname) && !/^\/account\/(login|verify|almash)(\/|$)/.test(pathname) && !/^\/shop\/jobs\/[^/]+\/(file|qc)\//.test(pathname) && method === 'GET' && !req.cookies.has('zil_session') && !req.cookies.has('__Host-zil_session')) {
    const to = req.nextUrl.clone(); to.pathname = '/account/login'; to.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(to, 307);
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  // Airwallex's payment form (REQ-064: card, Apple Pay and Google Pay in Airwallex's own frames) loads only on the pages that take a card
  const awx = /^\/(order|pay)\//.test(pathname) ? ' https://*.airwallex.com https://pay.google.com' : '';
  // the PDF pages: pdf.js reads some scanned pictures (JPEG 2000) with WebAssembly. Without it such a page shows blank.
  const wasm = /^\/(document\/|staff\/documents(\/|$)|staff\/supplier-prices|vendor\/pdfjs\/)/.test(pathname) ? " 'wasm-unsafe-eval'" : '';
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${awx}${awx && ' https://applepay.cdn-apple.com'}${dev ? " 'unsafe-eval'" : ''}${wasm}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "font-src 'self' data:", `connect-src 'self'${awx}`, `frame-src https://challenges.cloudflare.com${awx}`, "worker-src 'self'", "object-src 'none'", "base-uri 'none'",
    "form-action 'self'", pathname.startsWith('/partner-widget/') ? 'frame-ancestors *' : "frame-ancestors 'none'"
  ].join('; ');
  const h = new Headers(req.headers);
  for (const k of [...h.keys()]) if (k.startsWith('x-tenant') || k === 'x-is-zillions') h.delete(k);
  h.set('x-nonce', nonce);
  h.set('x-pathname', pathname);
  h.set('content-security-policy', csp);
  const res = NextResponse.next({ request: { headers: h } });
  res.headers.set('content-security-policy', csp);
  // public pages for visitors with no session may be kept at the edge, with a last-good copy (src/lib/edge-cache.ts)
  const keep = edgeCache(method, pathname, req.headers.get('cookie'));
  if (keep) res.headers.set(EDGE_HEADER, keep);
  res.headers.set('strict-transport-security', 'max-age=31536000; includeSubDomains');
  res.headers.set('x-content-type-options', 'nosniff');
  res.headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  res.headers.set('permissions-policy', permissionsPolicy(pathname, awx !== ''));
  return res;
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|live-map/|.*\\.(?:png|jpg|jpeg|svg|webp|ico|woff2?)$).*)'] };
