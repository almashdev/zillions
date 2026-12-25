import { isBot, pageField } from '@almash/kit/track';
import { geoFromHeaders } from '@almash/kit/live-map';
import { call } from '@/server/db';
import { seeVisit } from '@/server/live-map';
import { allowed, callerKey } from '@/server/session';
import { body, str } from '@/server/http';

// The first-party beacon: page views and a few named events, keyed by a salted daily hash of the network address
// (nothing identifies a person by itself). No third-party trackers. A page view, a beat every 45 seconds and the page's end
// also move the staff's Live map (app.visit_seen).
const KINDS = ['view', 'cart', 'checkout', 'quote', 'game'];
export async function POST(req: Request) {
  const ua = req.headers.get('user-agent');
  const b = await body(req, 4000);
  if (!b || isBot(ua) || !(await allowed('track', 120))) return new Response(null, { status: 204 });
  if (b.kind === 'beat' || b.kind === 'end') { await seeVisit(req, b.kind, { sid: b.sid, path: pageField(b.path, 500) }); return new Response(null, { status: 204 }); }
  // the long random part of a private link (an order, a cart, a size list) is never kept
  const path = (pageField(b.path, 500) ?? '').replace(/\/[0-9a-f]{20,}(?=\/|$)/gi, '/private');
  if (!/^\/[^ ]*$/.test(path) || /^\/(staff|admin|api|internal|sso)(\/|$)/.test(path)) return new Response(null, { status: 204 });
  const utm: Record<string, string> = {};
  for (const k of ['source', 'medium', 'campaign']) { const v = str((b.utm as Record<string, unknown> | undefined)?.[k], 80); if (v) utm[k] = v; }
  let referrer: string | null = null;
  try { const r = str(b.referrer, 300); if (r) { const u = new URL(r); if (u.host !== new URL(req.url).host) referrer = u.host; } } catch { /* not a URL */ }
  const at = geoFromHeaders(req.headers), place = [at.city, at.region].filter(Boolean).join(', ');
  if (b.page === true) await seeVisit(req, 'page', { sid: b.sid, path, referrer: pageField(b.referrer, 300), utm });
  await call('track_event', { visitor: await callerKey(), kind: KINDS.includes(String(b.kind)) ? b.kind : 'view', path, referrer, utm, detail: place ? { place } : {} }).catch(() => {});
  return new Response(null, { status: 204 });
}
