// "View as": an Admin reads the site as one customer. The cookie holds the key of that view; it counts on every page but
// the staff pages, which the Admin keeps using in another tab. The proxy decides once for a request (viewsAs) and tells
// the server with VIEW_HEADER; a visitor cannot set that header, the proxy writes it over.
export const VIEW_COOKIES = ['__Host-zil_view', 'zil_view'] as const;
export const VIEW_HEADER = 'x-view-as';
export const VIEW_STOP = '/api/account/view-stop';
export const VIEW_ENDED = 'This view has ended, so nothing was changed. Press Close at the top of the page.';
export const VIEW_ONLY = 'You are viewing this account. Nothing can be changed here.';
/** The key says when its view ends, and the cookie lives much longer than the view: a page that was left open for an hour
 *  is still part of it, so what is pressed there is refused and never counts as a visitor's. */
export const VIEW_MS = 30 * 60_000;
export const viewKeyMade = (secret: string, now = Date.now()): string => `${secret}.${now + VIEW_MS}`;
export const viewRefusal = (key: string, now = Date.now()): string => (Number(key.split('.')[1]) > now ? VIEW_ONLY : VIEW_ENDED);
const STAFF = /^\/(staff|admin|sso|investor|internal|staff-restore)(\/|$)|^\/api\/(staff|tick|ops|m|webhooks|agent|health)(\/|$)/;

/** Is this request part of the view? A route under /api answers the page that calls it, so the page decides. */
export function viewsAs(pathname: string, referer: string | null, hasKey: boolean): boolean {
  if (!hasKey || STAFF.test(pathname)) return false;
  if (!pathname.startsWith('/api/') || pathname === VIEW_STOP || !referer) return true;
  try { return !STAFF.test(new URL(referer).pathname); } catch { return true; }
}
