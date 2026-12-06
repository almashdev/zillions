import type { Shape } from '@almash/kit/loader/skeletons';

// Zillions' route map: which kit skeleton shape (@almash/kit/loader/skeletons, REQ-078) each page shows while it loads.

export type { Shape };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path segment that names one record (a job or quote number, an id) rather than a page. */
const isRecord = (s: string) => UUID.test(s) || /^(Z|Q|PR|J)-[A-Z0-9-]{3,}$/i.test(s) || /^\d+$/.test(s);
const PORTALS = ['admin', 'staff', 'account', 'shop'];

/** The skeleton for a page by its address (paths only; the search part never changes the shape). */
export function shapeFor(pathname: string): Shape {
  const parts = pathname.split('?')[0]!.split('#')[0]!.split('/').filter(Boolean);
  const [top, ...rest] = parts;
  if (!top) return 'home';
  if (!PORTALS.includes(top)) {
    // the catalogue is the list; a product, a custom page and a cost page are one product
    if (top === 'catalog' || top === 'blog' || top === 'bundles') return rest.length ? 'model' : 'models';
    if (top === 'product' || top === 'custom' || top === 'cost') return 'model';
    if (top === 'quote' || top === 'contact' || top === 'for-print-shops' || top === 'checkout') return 'form';
    return 'page';
  }
  const last = rest[rest.length - 1] ?? '';
  if (/calendar|schedule/.test(last)) return 'calendar';
  if (last === 'new' || last === 'edit' || /^(onboarding|request|profile|settings|site)$/.test(last)) return 'form';
  if (rest.some(isRecord)) return 'detail';
  if (top === 'account' || top === 'shop') return rest.length ? 'cards' : 'hero';
  if (!rest.length) return 'dashboard';
  return 'table';
}
