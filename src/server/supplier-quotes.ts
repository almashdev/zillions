import 'server-only';
import { crossSiteWriteRefused } from '@almash/kit/security';
import { createSupplierQuotes } from '@almash/kit/supplier-quotes/server';
import { originOf } from './http';
import { door, type Staff } from './session';
import { isRefusal } from './sign-docs';
import { files } from './storage';

// Supplier prices side by side (kit supplier-quotes, REQ-112): blanks and print work. The database decides who works with them.
export const supplierQuotes = createSupplierQuotes<Staff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  store: async () => files(),
  isRefusal,
  crossSite: (req) => crossSiteWriteRefused(req.method, originOf(req) + new URL(req.url).pathname, req.headers.get('origin'), req.headers.get('sec-fetch-site'), [])
});
