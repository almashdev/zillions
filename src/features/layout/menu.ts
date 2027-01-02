// REQ-083: the public menu, built by the kit's SiteMenu. Customer side only: the print-shop pages are never linked here (REQ-082).
import type { MenuItem } from '@almash/kit/site-menu';

// every kind of product the shop sells, each once (promo products come by quote)
const ALL_TYPES: Array<[label: string, type: string]> = [['T-Shirts', 't-shirt'], ['Hoodies', 'hoodie'], ['Crewnecks', 'crewneck'], ['Long Sleeves', 'long-sleeve'], ['Polos', 'polo'], ['Jackets', 'jacket'], ['Snapback Hats', 'hat-snapback'], ['Fitted Hats', 'hat-fitted'], ['Dad Hats', 'hat-dad'], ['Tote Bags', 'tote-bag']];
const SHOP_PAIRS = ALL_TYPES.map(([label, type]): [string, string] => [label, `/catalog?type=${type}`]);
const ALL_LINKS = SHOP_PAIRS.map(([label, href]) => ({ label, href }));

const SHOP: MenuItem = { label: 'Shop', href: '/catalog', allLabel: 'All products', children: [
  { label: 'T-Shirts', href: '/catalog?type=t-shirt' }, { label: 'Hoodies', href: '/catalog?type=hoodie' }, { label: 'Crewnecks', href: '/catalog?type=crewneck' },
  { label: 'Hats', href: '/catalog?type=hat-snapback' }, { label: 'Tote Bags', href: '/catalog?type=tote-bag' }, { label: 'All products', href: '/catalog' },
] };

/** The platform site shows everything; a white-label store shows its shop and the quote form only. */
export function menuFor(isPlatform: boolean): MenuItem[] {
  if (!isPlatform) return [SHOP, { label: 'Get a quote', href: '/quote' }];
  return [
    { ...SHOP, children: [...ALL_LINKS, { label: 'All products', href: '/catalog' }] },
    { label: 'Services', href: '/services', allLabel: 'All services', children: [
      { label: 'Screen printing', href: '/services/screen-printing' }, { label: 'Embroidery', href: '/services/embroidery' },
      { label: 'DTF printing', href: '/services/dtf' }, { label: 'DTG printing', href: '/services/dtg' }, { label: 'Decoration methods', href: '/decoration' },
    ] },
    { label: 'Bundles', href: '/bundles' },
    { label: 'How it works', href: '/how-it-works' },
    { label: 'Resources', href: '/guides', allLabel: 'Guides', children: [
      { label: 'Price calculator', href: '/tools/price-calculator' }, { label: 'Method picker', href: '/tools/method-picker' }, { label: 'Size guide', href: '/tools/size-guide' }, { label: 'Artwork checklist', href: '/tools/artwork-checklist' },
      { label: 'Price guides', href: '/cost' }, { label: 'Rush orders', href: '/rush-orders' }, { label: 'Comparisons', href: '/compare' }, { label: 'Brands', href: '/brands' }, { label: 'Use cases', href: '/for' },
      { label: 'Blog', href: '/blog' }, { label: 'FAQ', href: '/faq' }, { label: 'Contact', href: '/contact' },
    ] },
    { label: 'Get a quote', href: '/quote' },
  ];
}

/** The footer: short groups, each address once. A store sees its shop and the ways to ask. */
export function footerGroups(isPlatform: boolean, gifts = false): Array<{ title: string; links: Array<[label: string, href: string]> }> {
  const shop = { title: 'Shop', links: [['T-Shirts', '/catalog?type=t-shirt'], ['Hoodies', '/catalog?type=hoodie'], ['Hats', '/catalog?type=hat-snapback'], ['Tote Bags', '/catalog?type=tote-bag'], ['All Products', '/catalog']] as Array<[string, string]> };
  if (!isPlatform) return [shop, { title: 'Help', links: [['Get a Quote', '/quote'], ['Contact', '/contact']] }];
  return [
    { title: 'Clothing', links: SHOP_PAIRS.slice(0, 6) },
    { title: 'Hats and bags', links: [...SHOP_PAIRS.slice(6), ['All Products', '/catalog'], ['Bundles', '/bundles']] },
    { title: 'Methods', links: [['Screen Printing', '/services/screen-printing'], ['Embroidery', '/services/embroidery'], ['DTF Printing', '/services/dtf'], ['DTG Printing', '/services/dtg'], ['Comparisons', '/compare'], ['Glossary', '/decoration']] },
    { title: 'Plan your order', links: [['Price Calculator', '/tools/price-calculator'], ['Method Picker', '/tools/method-picker'], ['Size Guide', '/tools/size-guide'], ['Artwork Checklist', '/tools/artwork-checklist'], ['Price Guides', '/cost'], ['Rush Orders', '/rush-orders']] },
    { title: 'Explore', links: [['By Product', '/custom'], ['By Brand', '/brands'], ['By Use Case', '/for'], ['By Place', '/in'], ['All Guides', '/guides'], ['Blog', '/blog']] },
    { title: 'Help', links: [['Get a Quote', '/quote'], ['Contact', '/contact'], ['FAQ', '/faq'], ['How It Works', '/how-it-works'], ['Shipping', '/shipping'], ['Cancellations', '/cancellations'], ...(gifts ? [['Gift Cards', '/gift-cards'] as [string, string]] : [])] }
  ];
}

/** Customer pages never link or name the print-shop side. */
export const PRINT_SHOP_SIDE = [/print-shops?/i];
