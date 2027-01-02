import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { visitSeen, type VisitEvent } from '@almash/kit/live-map/beacon';
import { createLiveMapNow, createLiveMapRead, type LiveMapRpc } from '@almash/kit/live-map/server';
import type { LiveData } from '@almash/kit/live-map';
import { callNamed } from './db';
import { env } from './env';
import { callerKey, currentStaff, type Staff } from './session';

// The Live map (REQ-112, kit live-map): the visits come from this site's own beacon (/api/track); every staff role reads
// Visitors, so every role reads the map, and the hub reads it on its signed route. The database checks the person again.
const rpc: LiveMapRpc = <T,>(fn: string, a: Record<string, unknown>) => callNamed<T>(fn as never, a as never);
/** Pages that hold a private link or a person's own things: never a visit. The cart, the checkout and the quote form are. */
export const PRIVATE = /^\/(q|sizes|po|order|review|notifications|unsubscribe|shop|link-expired|staff-restore|sign|document|meet|calendar|files|app-links|investors?|partner|partner-widget|cancellations)(\/|$)/i;
const staffCookies = () => [cookieName(env.slug), 'zil_staff'];

/** One sign of life of a public page. A staff browser, a bot and a private page are left out; it never fails the visitor. */
export async function seeVisit(req: Request, event: VisitEvent, v: { sid?: unknown; path?: unknown; referrer?: unknown; utm?: Record<string, string> }): Promise<boolean> {
  return visitSeen(rpc, { headers: req.headers, event, path: v.path, visitor: await callerKey(), session: typeof v.sid === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(v.sid) ? v.sid : null, referrer: v.referrer, utm: v.utm,
    staff: (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => staffCookies().some((n) => c.startsWith(`${n}=`)))
  }, { skip: PRIVATE, host: new URL(req.url).hostname, allowHeadless: !env.isProduction });
}

const read = createLiveMapRead({ rpc }), readNow = createLiveMapNow({ rpc });
// one answer is shared by everyone of a role, but a salesperson's own: the links to other people's leads are left out of it
const viewer = (s: Staff) => ({ id: s.id, aal: s.aal, role: s.role === 'sales' ? `sales:${s.id}` : s.role });
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
export const liveMap = {
  /** GET of /api/staff/live-map: everything, `?now=1` who is on the site at this moment, `?since=` after something new came in */
  async GET(req: Request): Promise<Response> {
    const s = await currentStaff();
    if (!s) return json({ error: 'Sign in again to see the map.' }, 401);
    if (s.aal !== 'aal2') return json({ error: 'Confirm your second step to continue.' }, 403);
    try { return json(await liveMap.part(s, new URL(req.url).searchParams)); } catch { return json({ error: 'The map could not be read.' }, 503); }
  },
  part: async (s: Staff, q: URLSearchParams): Promise<unknown> => (q.get('now') === '1' ? (await readNow(viewer(s))) ?? { light: false } : read(viewer(s), q.get('since'))),
  /** the same answer for the page's first paint and the phone app; null when it cannot be read now */
  first: (s: Staff): Promise<LiveData | null> => read(viewer(s)).catch(() => null),
  /** everything, for the hub's signed route only */
  hub: () => read(null)
};
