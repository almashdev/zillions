import type { SiteSeo } from '@almash/kit/seo';

// The facts the SEO kit builds from. The origin is a setting (zil.settings 'site'); this is the build-time default.
export const ORIGIN = (process.env.SITE_ORIGIN ?? 'https://zillions.ink').replace(/\/$/, '');
export const SITE: SiteSeo = { origin: ORIGIN, name: 'Zillions', titleSuffix: ' | Zillions', locale: 'en-CA', defaultImage: '/og?title=Custom%20merch%2C%20made%20to%20order', logo: '/Icon.png' };
// the city is Toronto (owner, Dec 25 2026); the street address is a setting and never in this public repository
export const ORG = { description: 'Zillions is a custom merch company in Toronto, Ontario: screen printing, embroidery, DTF and DTG on T-shirts, hoodies, hats and totes, with live prices and online ordering.',
  email: 'hello@zillions.ink', foundingYear: 2017, address: { city: '', region: 'ON', country: 'CA' } };

export const METHOD_LABEL: Record<string, string> = { screen_print: 'screen printing', embroidery: 'embroidery', dtf: 'DTF printing', dtg: 'DTG printing' };
export const METHOD_SLUG: Record<string, string> = { screen_print: 'screen-printing', embroidery: 'embroidery', dtf: 'dtf', dtg: 'dtg' };
export const SLUG_METHOD: Record<string, 'screen_print' | 'embroidery' | 'dtf' | 'dtg'> = { 'screen-printing': 'screen_print', embroidery: 'embroidery', dtf: 'dtf', dtg: 'dtg' };
export const PRODUCT_TYPES: Array<{ type: string; slug: string; plural: string; singular: string; methods: Array<'screen_print' | 'embroidery' | 'dtf' | 'dtg'> }> = [
  { type: 't-shirt', slug: 't-shirts', plural: 'T-shirts', singular: 'T-shirt', methods: ['screen_print', 'embroidery', 'dtf', 'dtg'] },
  { type: 'hoodie', slug: 'hoodies', plural: 'hoodies', singular: 'hoodie', methods: ['screen_print', 'embroidery', 'dtf', 'dtg'] },
  { type: 'crewneck', slug: 'crewnecks', plural: 'crewneck sweatshirts', singular: 'crewneck sweatshirt', methods: ['screen_print', 'embroidery', 'dtf', 'dtg'] },
  { type: 'long-sleeve', slug: 'long-sleeve-shirts', plural: 'long sleeve shirts', singular: 'long sleeve shirt', methods: ['screen_print', 'dtf', 'dtg'] },
  { type: 'polo', slug: 'polos', plural: 'polo shirts', singular: 'polo shirt', methods: ['embroidery', 'dtf'] },
  { type: 'jacket', slug: 'jackets', plural: 'jackets', singular: 'jacket', methods: ['embroidery', 'dtf'] },
  { type: 'hat-snapback', slug: 'snapback-hats', plural: 'snapback hats', singular: 'snapback hat', methods: ['embroidery'] },
  { type: 'hat-fitted', slug: 'fitted-hats', plural: 'fitted hats', singular: 'fitted hat', methods: ['embroidery'] },
  { type: 'hat-dad', slug: 'dad-hats', plural: 'dad hats', singular: 'dad hat', methods: ['embroidery'] },
  { type: 'tote-bag', slug: 'tote-bags', plural: 'tote bags', singular: 'tote bag', methods: ['screen_print', 'dtf', 'embroidery'] }
];
export const QTY_BANDS = [12, 24, 50, 100, 250, 500, 1000] as const;
