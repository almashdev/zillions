import { llmsTxt } from '@almash/kit/seo';
import { answerLinks } from '@almash/kit/answers';
import { answers } from '@/lib/answers';
import { PRINT_SHOP_SIDE } from '@/features/layout/menu';
import { siteData } from '@/server/settings';
import { STATIC_PAGES } from '@/lib/pages';
import { ORG, SITE } from '@/lib/site-seo';
import { fromPrice, METHOD_LABEL, money, PRODUCT_TYPES, shippingFacts, speedDays } from '@/lib/seo-pages';

// llms.txt for AI assistants, from the same facts as the pages.
export const dynamic = 'force-dynamic';
export async function GET() {
  await siteData();
  const ship = shippingFacts();
  const shops = (path: string) => PRINT_SHOP_SIDE.some((re) => re.test(path));
  const section = (title: string, key: string) => ({ title, links: STATIC_PAGES.filter((p) => p.section === key && p.path !== '/' && !shops(p.path)).map((p) => ({ name: p.label, path: p.path, note: p.description })) });
  const body = llmsTxt({
    name: 'Zillions', url: SITE.origin, summary: ORG.description, email: ORG.email, serviceArea: 'Canada', updated: new Date().toISOString().slice(0, 10),
    sections: [answerLinks(answers()), section('Shop', 'shop'), section('Decoration methods', 'services'), section('Guides', 'guides'), section('Company', 'company'),
      { title: 'For print shops, not for customers', links: STATIC_PAGES.filter((p) => shops(p.path)).map((p) => ({ name: p.label, path: p.path, note: p.description })) },
      { title: 'Products', links: PRODUCT_TYPES.map((p) => { const f = fromPrice(p, 50); return { name: `Custom ${p.plural}`, path: `/custom/${p.slug}`, note: `From ${money(f.perPiece)} a piece at 50 pieces with ${METHOD_LABEL[f.method]}, setup included` }; }) }],
    facts: [['Shipping', `${money(ship.flat)} flat in Canada, free from ${money(ship.freeFrom)}`], ['Currency', 'Canadian dollars, tax added at checkout by province'],
      ...speedDays().map((s): [string, string] => [`${s.label} delivery`, `${s.days[0]} to ${s.days[1]} business days from the day of the order`])]
  });
  return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
