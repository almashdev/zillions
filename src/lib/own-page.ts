import { isCrawler } from '@almash/kit/security';

/** Whether a write was sent by a browser from a page of the same site: the headers a page cannot set itself, and no script or crawler by name. */
export function fromOwnPage(req: Pick<Request, 'headers'>): boolean {
  const h = (n: string) => req.headers.get(n) ?? '';
  const ua = h('user-agent');
  if (!/^Mozilla\/5\.0 /.test(ua) || /headless/i.test(ua) || isCrawler(ua.replace(/cubot/gi, '')) || !h('accept-language')) return false;
  let from = '';
  try { from = new URL(h('origin')).host; } catch { return false; }
  const site = h('sec-fetch-site');
  return from === (h('x-forwarded-host') || h('host')) && (site === '' || site === 'same-origin');
}
