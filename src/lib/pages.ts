import type { Metadata } from 'next';
import { pageMeta } from '@almash/kit/seo';
import { SITE } from './site-seo';

// The fixed public pages: one place for their titles and descriptions, read by each page's metadata, the sitemap,
// llms.txt and the unit test that checks lengths and duplicates (tests/unit/seo.test.ts).
export interface StaticPage { path: string; title: string; description: string; label: string; section: 'shop' | 'services' | 'company' | 'guides' }
export const STATIC_PAGES: StaticPage[] = [
  { path: '/', label: 'Home', section: 'shop', title: 'Custom Merch Made to Order in Canada', description: 'Custom T-shirts, hoodies, hats and totes with screen printing, embroidery, DTF and DTG. See your price as you design, order online, shipped across Canada.' },
  { path: '/catalog', label: 'Catalogue', section: 'shop', title: 'Custom Apparel Catalogue', description: 'Browse blank T-shirts, hoodies, crewnecks, hats and tote bags ready for your logo. Pick a product, add your design and see the price for your quantity.' },
  { path: '/bundles', label: 'Bundles', section: 'shop', title: 'Custom Merch Bundles at Fixed Prices', description: 'Six ready-made merch bundles for teams, events and brand launches. One fixed price in Canadian dollars covers the garments, the decoration and the setup.' },
  { path: '/quote', label: 'Get a quote', section: 'shop', title: 'Get a Custom Merch Quote', description: 'Tell us the products, quantities and decoration you need and see an estimate as you type. A person at Zillions confirms your quote within one business day.' },
  { path: '/services', label: 'Decoration methods', section: 'services', title: 'Decoration Methods Compared', description: 'Screen printing, embroidery, DTF and DTG compared: what each method is best for, where it prints, how it is priced and how to choose for your order.' },
  { path: '/services/screen-printing', label: 'Screen printing', section: 'services', title: 'Custom Screen Printing in Canada', description: 'Screen printing for custom T-shirts, hoodies and totes. Priced by ink colours and quantity, with the setup cost shown up front. Best value on larger runs.' },
  { path: '/services/embroidery', label: 'Embroidery', section: 'services', title: 'Custom Embroidery in Canada', description: 'Embroidered logos on hats, polos, jackets and hoodies. Priced by stitch count and quantity, with a one-time digitizing fee shown before you order.' },
  { path: '/services/dtf', label: 'DTF printing', section: 'services', title: 'DTF Printing for Custom Apparel', description: 'Direct to film transfers for full-colour designs on cotton, polyester and blends. Priced by print size, colours and quantity, with no setup fee.' },
  { path: '/services/dtg', label: 'DTG printing', section: 'services', title: 'DTG Printing for Custom T-Shirts', description: 'Direct to garment printing for detailed, full-colour artwork on cotton. Priced by print size and garment colour, with no setup fee, from a single piece.' },
  { path: '/cost', label: 'Price guides', section: 'guides', title: 'Custom Merch Price Guides', description: 'What custom T-shirts, hoodies, hats and totes cost at 12 to 1,000 pieces, by decoration method. Every figure comes from the same pricing our checkout uses.' },
  { path: '/shipping', label: 'Shipping', section: 'guides', title: 'Shipping Custom Merch Across Canada', description: 'How Zillions ships custom merch in Canada: the flat shipping price, the order value that ships free, delivery times by speed and the sales tax by province.' },
  { path: '/for-print-shops', label: 'For print shops', section: 'company', title: 'Print Shop Partner Programme', description: 'Run your print shop storefront on Zillions: your own branded store, your pricing, online ordering and payments. Apply with your equipment and capacity.' },
  { path: '/partners', label: 'Partner programme', section: 'company', title: 'Zillions Partner Programme for Clubs', description: 'Send your club, school or audience to Zillions with your own link and earn a share of every custom merch order, paid by bank transfer.' },
  { path: '/print-shops', label: 'Partner print shops', section: 'company', title: 'Print for Zillions: Paid Shop Jobs', description: 'For print shops: how Zillions jobs, blanks and payouts work, which shops are in the network today, and how your shop applies to join it.' },
  { path: '/contact', label: 'Contact', section: 'company', title: 'Contact the Zillions Team', description: 'Questions about an order, artwork or a large run? Send Zillions a message and a person on the team replies by email within one business day.' },
  { path: '/how-it-works', label: 'How it works', section: 'guides', title: 'How Ordering Custom Merch Works', description: 'Six steps from idea to delivery: design and price your merch, approve a proof before we print, track your shipment and review your order when it arrives.' },
  { path: '/guides', label: 'Guides', section: 'company', title: 'Guides for Ordering Custom Merch', description: 'Price guides, shipping times and decoration methods in one place, so you can compare screen printing, embroidery, DTF and DTG before you order.' },
  { path: '/rush-orders', label: 'Rush orders', section: 'company', title: 'Rush Custom T-Shirts, Hoodies and Hats', description: 'How fast a rush custom merch order arrives in Canada, what rush adds to the price for each product, and what you can do to keep your date.' },
  { path: '/cancellations', label: 'Cancellations', section: 'company', title: 'Cancellations and Refunds Policy', description: 'When you can cancel a custom merch order, how refunds are paid, and what we do within 14 days if an order arrives misprinted or damaged.' },
  { path: '/reviews', label: 'Reviews', section: 'company', title: 'Customer Reviews of Zillions Orders', description: 'Reviews from customers whose custom merch was delivered. Every review comes from a real order, and our team publishes each one after reading it.' },
  { path: '/blog', label: 'Blog', section: 'company', title: 'Custom Merch Guides and News', description: 'Guides from the Zillions team: choosing a decoration method, preparing artwork for print, planning quantities and ordering merch for a team.' },
  { path: '/about', label: 'About', section: 'company', title: 'About Zillions, Custom Merch in Canada', description: 'Custom screen printing, embroidery, DTF and DTG since 2017, with live prices, a proof before every order and shipping to every province and territory.' },
  { path: '/faq', label: 'FAQ', section: 'company', title: 'Custom Merch Questions and Answers', description: 'Minimums, proofs, artwork files, production times, shipping, payment and cancellations: straight answers before your first Zillions order.' },
  { path: '/answers', label: 'Answers', section: 'guides', title: 'Answers Before You Order Custom Merch', description: 'Who prints small orders, embroiders hats, does DTF or makes team hoodies in Toronto and across Canada, what each costs today and how to order it.' },
  { path: '/terms', label: 'Terms', section: 'company', title: 'Terms of Sale and Use', description: 'The terms for every Zillions order: prices and quotes, your artwork, proofs, payment, cancellations, production, shipping and the reprint guarantee.' },
  { path: '/privacy', label: 'Privacy', section: 'company', title: 'Privacy Policy for Zillions', description: 'How Zillions collects, uses and protects personal information under PIPEDA and CASL: what we keep, who helps us run the store and the choices you have.' },
  { path: '/brands', label: 'Brands', section: 'guides', title: 'Custom Apparel by Brand', description: 'Custom printing and embroidery on Gildan, Champion, Patagonia, Port Authority and dozens more brands. Pick a brand to see the fit and the price.' },
  { path: '/decoration', label: 'Decoration glossary', section: 'guides', title: 'Decoration Methods and Their Other Names', description: 'Screen printing, DTG, embroidery, vinyl, heat press, DTF and sublimation, each with the other names it goes by, what it costs and what it suits.' },
  { path: '/placement', label: 'Placement', section: 'guides', title: 'Where to Put Your Design on Apparel', description: 'Left chest, center chest, full back, sleeve and hat placements: the usual size, the methods that suit each place and what each costs.' },
  { path: '/compare', label: 'Comparisons', section: 'guides', title: 'Decoration Method and Placement Comparisons', description: 'Side by side: screen printing vs DTG, embroidery vs vinyl, left chest vs center chest and more, with the price for 50 pieces.' },
  { path: '/for', label: 'Use cases', section: 'guides', title: 'Custom Merch by Use Case', description: 'Team uniforms, events, fundraisers, school spirit, parties and more: what to order, how many, which decoration to pick and where to put it.' },
  { path: '/in', label: 'Places', section: 'guides', title: 'Custom Merch by Place and Shipping', description: 'Custom apparel shipped to every province and territory. Pick your province or city to see shipping, delivery time, prices and every decoration option.' },
  { path: '/tools', label: 'Tools', section: 'guides', title: 'Free Tools for Planning Custom Merch', description: 'A price calculator, a decoration method picker, a print size and placement guide and an artwork file checklist. Free to use, no account needed.' },
  { path: '/tools/price-calculator', label: 'Price calculator', section: 'guides', title: 'Custom T-Shirt and Merch Price Calculator', description: 'Set the product, quantity, colours and size to see the price a piece and the total with every decoration method, from the pricing our checkout uses.' },
  { path: '/tools/method-picker', label: 'Method picker', section: 'guides', title: 'Which Printing Method Should I Pick?', description: 'Three questions about the garment, the artwork and the quantity lead to one decoration method, with the reason and the price for your order.' },
  { path: '/tools/size-guide', label: 'Size and placement guide', section: 'guides', title: 'Print Size and Placement Guide', description: 'How large to print and where: left chest, full front, back, sleeve, hood, hat and tote, each drawn on the garment with its usual size in inches.' },
  { path: '/tools/artwork-checklist', label: 'Artwork checklist', section: 'guides', title: 'Artwork File Checklist for Printing', description: 'Check on your own device whether a picture is large enough to print sharp, then go through the list of file, background, colour and lettering checks.' },
  { path: '/careers', label: 'Careers', section: 'company', title: "Careers and Open Roles at Zillions", description: 'Open roles at Zillions, the custom merch company in Toronto, Ontario. See what we are hiring for and apply through the Almash careers application.' }
];
const BY_PATH = new Map(STATIC_PAGES.map((p) => [p.path, p]));

/** The share image says what the page is about. */
const shareImage = (title: string) => `/og?title=${encodeURIComponent(title)}`;
/** Next.js metadata for a fixed page. */
export function staticMeta(path: string): Metadata {
  const p = BY_PATH.get(path);
  if (!p) throw new Error(`no static page ${path}`);
  return pageMeta(SITE, { title: p.title, description: p.description, path, image: shareImage(p.title) }) as Metadata;
}
/** Metadata for a generated page. `index: false` gives noindex and no canonical (kit pageMeta). */
export const dynamicMeta = (o: { title: string; description: string; path: string; index?: boolean; rawTitle?: boolean; type?: 'website' | 'article'; published?: string | null; modified?: string | null }): Metadata =>
  pageMeta(SITE, { title: o.title, rawTitle: o.rawTitle, description: o.description, path: o.path, image: shareImage(o.title), noindex: o.index === false, type: o.type, published: o.published, modified: o.modified }) as Metadata;
export const privateMeta = (title: string): Metadata => ({ title: `${title}${SITE.titleSuffix}`, robots: { index: false, follow: false } });
/** Shorten to a length at a word boundary (titles are cut between words, never inside one). */
export const fit = (s: string, max: number): string => (s.length <= max ? s : s.slice(0, s.lastIndexOf(' ', max)).replace(/[\s,:&-]+$/, ''));
/** A text as its sentences. A short form with a full stop inside a name (St. John's) does not end one. */
export const sentences = (s: string): string[] => s.split(/(?<=[.?!])(?<!\b(?:St|Ste|Mt|Ft|Dr|No)\.)\s+(?=[A-Z0-9"$])/).map((x) => x.trim()).filter(Boolean);
const LOOSE = /[\s,:;(&-]+$|\s(?:a|an|and|or|the|with|for|from|in|on|of|to|at|by|how|what|when|where|which|plus|is|are)$/i;
/** A search description of whole sentences: the ones that fit, in order. When the first is too long by itself it ends at its
 *  last comma (or word) with a full stop, never in the middle of a thought. */
export function sayWithin(s: string, max = 160, min = 70): string {
  let out = '';
  for (const x of sentences(s)) if (out.length + (out ? 1 : 0) + x.length <= max) out += (out ? ' ' : '') + x;
  if (out.length >= min) return out;
  if (s.length <= max) return s;
  let cut = s.slice(0, s.lastIndexOf(' ', max - 1));
  const comma = cut.lastIndexOf(', ');
  if (comma >= min) cut = cut.slice(0, comma);
  while (LOOSE.test(cut)) cut = cut.replace(LOOSE, '');
  return /[.?!]$/.test(cut) ? cut : `${cut}.`;
}
