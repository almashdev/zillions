// Brands the SanMar Canada feed carries that the SEO brand list (src/lib/seo/brands.ts) does not know yet (REQ-028, REQ-029).
// Prints one RAW line per missing brand, ready to paste into brands.ts. The pages render without the database, so the list
// stays in code; run this after the first live sync and after SanMar adds brands.
//   DATABASE_URL=postgresql://... node --experimental-strip-types scripts/sanmar-brands.mts
import postgres from 'postgres';
import { BRANDS } from '../src/lib/seo/brands.ts';

const url = process.env.DATABASE_URL ?? process.env.ZIL_PGURL;
if (!url) { console.error('Set DATABASE_URL'); process.exit(2); }
const L: Record<string, string> = { 't-shirt': 't', hoodie: 'h', crewneck: 'c', 'long-sleeve': 'l', polo: 'p', jacket: 'j', 'hat-snapback': 's', 'hat-dad': 'd', 'tote-bag': 'b' };
const slug = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\+/g, '-plus-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const known = new Set(BRANDS.map((b) => b.slug));
const sql = postgres(url, { max: 1 });
const rows = await sql<{ brand: string; types: string[] }[]>`select brand, array_agg(distinct product_type) as types from zil.products where price_source = 'sanmar' and brand <> '' group by brand order by brand`;
let n = 0;
for (const r of rows) {
  if (known.has(slug(r.brand))) continue;
  const letters = [...new Set(r.types.map((t) => L[t]).filter(Boolean))].join('') || 't';
  console.log(`${r.brand}|${letters}|b|m|makes blank apparel sold through SanMar Canada`); n++;
}
console.error(`${n} brand(s) missing from brands.ts of ${rows.length} in the feed`);
await sql.end();
