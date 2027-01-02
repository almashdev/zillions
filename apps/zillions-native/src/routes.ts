// Which native screen opens for a site address (REQ-094). Pure TypeScript: no React import, so it runs under node --test.
// Each slice (src/slices/*.ts) lists its own routes; the first match wins, and a public page nobody listed opens in
// the Page screen, which reads the site's own words, images and links (server route GET /screen).
export interface RouteDef { pattern: string; screen: string }
export interface Match { screen: string; params: Record<string, string> & { path: string }; rest: string[] }

/** Pattern pieces: `:name` is one segment, a trailing `*` takes the rest. */
export function matchPath(defs: readonly RouteDef[], address: string, origin = 'https://zillions.ink'): Match | null {
  let url: URL;
  try { url = new URL(address, origin); } catch { return null; }
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
  const segs = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
  for (const d of defs) {
    const want = d.pattern.split('/').filter(Boolean);
    const params: Record<string, string> = {};
    let rest: string[] = [], ok = true;
    for (let i = 0; i < want.length && ok; i++) {
      const w = want[i]!;
      if (w === '*') { rest = segs.slice(i); ok = rest.length > 0; break; }
      if (segs[i] === undefined) ok = false;
      else if (w.startsWith(':')) params[w.slice(1)] = segs[i]!;
      else ok = w === segs[i];
    }
    if (ok && (want[want.length - 1] === '*' || want.length === segs.length)) {
      for (const [k, v] of url.searchParams) params[`q_${k}`] = v;
      return { screen: d.screen, params: { ...params, path: path + url.search }, rest };
    }
  }
  return null;
}

/** Private areas never open in the reader. */
export const PRIVATE = ['/account', '/staff', '/admin', '/shop', '/investor', '/api', '/internal', '/sso', '/order', '/gift-cards', '/invoice', '/po', '/sign', '/document', '/meet', '/calendar', '/q', '/sizes', '/partner', '/review', '/notifications', '/checkout', '/cart', '/unsubscribe', '/staff-restore'];
export const isPrivate = (path: string) => PRIVATE.some((x) => path === x || path.startsWith(`${x}/`));

/** The screen for an address: a listed route, else the reader for a public page, else null (open nothing). */
export function resolve(defs: readonly RouteDef[], address: string, origin?: string): Match | null {
  const m = matchPath(defs, address, origin);
  if (m) return m;
  let url: URL;
  try { url = new URL(address, origin ?? 'https://zillions.ink'); } catch { return null; }
  if (url.origin !== (origin ?? 'https://zillions.ink') && !address.startsWith('/')) return null;
  if (isPrivate(url.pathname)) return null;
  return { screen: 'Page', params: { path: url.pathname }, rest: [] };
}

/** Pages of a signed-in customer or print shop member. A signing link carries its own key, so it needs no sign-in. */
export function needsCustomer(path: string): boolean {
  const p = path.split('?')[0]!;
  return (/^\/account(\/|$)/.test(p) && p !== '/account/login' && p !== '/account/email') || (/^\/shop(\/|$)/.test(p) && !/^\/shop\/agreement\/./.test(p));
}
