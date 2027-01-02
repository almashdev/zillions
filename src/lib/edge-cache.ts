// Which answers the edge (Cloudflare in front of the server) may keep, and for how long. Only public pages for visitors
// with no session: the answer is the same for everyone on that host. The header is CDN-Cache-Control, which the edge
// reads and browsers ignore, so a browser always asks again and a signed-in person is never served a kept page.
// stale-while-revalidate and stale-if-error are the last-good copy: when the server is slow or down the edge keeps
// serving the page it has (infra/edge-cache.md holds the one cache rule this needs).
const PRIVATE = /^\/(api|internal|sso|staff|admin|investor|account|cart|checkout|order|pay|invoice|gift-cards|q|sizes|review|notifications|partner|files|sign|document|meet|calendar|unsubscribe|shop|po|healthz|og)(\/|$)|^\/indexnow\.txt$/;
const SESSION = /(?:^|;\s*)(?:__Host-)?(?:zil_session|zil_view|zil_staff|zillions_staff|zil_sso|zillions_sso|zil_gsc)=/;
const FAST = /^\/(catalog|product|cost|bundles)(\/|$)/;
export const EDGE_HEADER = 'cdn-cache-control';

export function edgeCache(method: string, pathname: string, cookie: string | null | undefined): string | null {
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (PRIVATE.test(pathname)) return null;
  if (cookie && SESSION.test(cookie)) return null;
  // pages that show prices follow a settings change within a minute; the rest within five
  const fresh = FAST.test(pathname) ? 60 : 300;
  return `public, max-age=${fresh}, stale-while-revalidate=86400, stale-if-error=604800`;
}
