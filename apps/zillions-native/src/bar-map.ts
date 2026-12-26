import type { BarMap } from '@almash/kit/native-app/bar-map';
import { isPrivate, PRIVATE } from './routes.ts';

// The buttons at the top of every page opened over the tabs, once for the whole app (the kit lays them out). The tabs keep the
// app's own top (shell.tsx: the logo and the switch between portals). `start` shows only when more than one page is open.
/** Pages whose address is a key or a person's own: never a Share button. */
const KEYED = [...PRIVATE, '/pay', '/r', '/partner-feed', '/partner-widget', '/link-expired'];
export const isKeyed = (path: string) => isPrivate(path) || KEYED.some((k) => path === k || path.startsWith(`${k}/`));
const LINK = { main: ['start'], more: ['help'] };
const STAFF = { main: ['alerts'], more: ['page', 'today', 'start', 'help'] };
export const BAR_MAP: BarMap = {
  page: { main: ['cart', 'share'], more: ['start', 'help'] },   // a public page or a page of the shop
  '/account/*': { main: ['cart'], more: ['start', 'help'] },
  '/cart': { main: ['start'], more: ['help'] },
  '/shop/*': LINK, '/investor/*': LINK,
  '/staff/*': STAFF, '/admin/*': STAFF,
  ...Object.fromEntries(KEYED.filter((p) => !['/account', '/shop', '/investor', '/staff', '/admin', '/cart', '/api', '/internal', '/sso'].includes(p)).flatMap((p) => [[p, LINK], [`${p}/*`, LINK]])),
  '/cart/*': LINK
};
export interface BarLinks { alerts: string | null; today: string | null; cart: string | null; help: string | null; /** what Share sends */ share: string | null }
/** Where the buttons go on this page, for a person with these roles. A page never offers itself. */
export function barLinks(address: string, roles: readonly string[], site: string): BarLinks {
  const at = address.split(/[?#]/)[0]!.replace(/(.)\/$/, '$1'), unless = (to: string) => (at === to ? null : to);
  const portal = (p: string) => at === p || at.startsWith(`${p}/`);
  const staff = portal('/staff') || portal('/admin') ? roles.some((r) => r === 'staff' || r === 'admin') : false;
  const guide = staff ? '/staff/guides' : portal('/shop') && roles.includes('shop') ? '/shop/guide' : portal('/account') && roles.includes('customer') ? '/account/guide' : '/contact';
  return { alerts: staff ? unless('/staff/alerts') : null, today: staff ? unless('/staff') : null, cart: unless('/cart'), help: unless(guide), share: isKeyed(at) ? null : `${site}${at === '/' ? '' : at}` };
}
