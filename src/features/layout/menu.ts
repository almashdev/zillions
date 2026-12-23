// REQ-083: the public menu, built by the kit's SiteMenu. Customer side only: the print-shop pages are never linked here (REQ-082).
import type { MenuItem } from '@almash/kit/site-menu';

const SHOP: MenuItem = { label: 'Shop', href: '/catalog', allLabel: 'All products', children: [
  { label: 'T-Shirts', href: '/catalog?type=t-shirt' }, { label: 'Hoodies', href: '/catalog?type=hoodie' }, { label: 'Crewnecks', href: '/catalog?type=crewneck' },
  { label: 'Hats', href: '/catalog?type=hat-snapback' }, { label: 'Tote Bags', href: '/catalog?type=tote-bag' }, { label: 'All products', href: '/catalog' },
] };

/** The platform site shows everything; a white-label store shows its shop and the quote form only. */
export function menuFor(isPlatform: boolean): MenuItem[] {
  if (!isPlatform) return [SHOP, { label: 'Get a quote', href: '/quote' }];
  return [
    SHOP,
    { label: 'Services', href: '/services', allLabel: 'All services', children: [
      { label: 'Screen printing', href: '/services/screen-printing' }, { label: 'Embroidery', href: '/services/embroidery' },
      { label: 'DTF printing', href: '/services/dtf' }, { label: 'DTG printing', href: '/services/dtg' }, { label: 'Decoration methods', href: '/decoration' },
    ] },
    { label: 'Bundles', href: '/bundles' },
    { label: 'How it works', href: '/how-it-works' },
    { label: 'Resources', href: '/guides', allLabel: 'Guides', children: [
      { label: 'Guides', href: '/guides' }, { label: 'Cost guide', href: '/cost' }, { label: 'Brands', href: '/brands' },
      { label: 'Places', href: '/in' }, { label: 'Compare', href: '/compare' }, { label: 'Blog', href: '/blog' }, { label: 'FAQ', href: '/faq' }, { label: 'Contact', href: '/contact' },
    ] },
    { label: 'Get a quote', href: '/quote' },
  ];
}

/** Customer pages never link or name the print-shop side. */
export const PRINT_SHOP_SIDE = [/print-shops?/i];
