#!/usr/bin/env node
// One-time import of the Shopify store into the own database: products, and customers who agreed to hear from the shop.
// After it the own database is the source of truth and the Shopify store is retired (docs/handoff/OWNER_STEPS.md).
//
// Dry run by default: it reads, maps and reports, and writes nothing.
//   node scripts/import-shopify.mjs --file export/products.json                 products from a saved export (dry run)
//   node scripts/import-shopify.mjs --file export/products.json --apply         write them (needs DATABASE_URL)
//   node scripts/import-shopify.mjs --live                                      read the store itself (dry run)
// --live needs SHOPIFY_STORE (name.myshopify.com) and SHOPIFY_ADMIN_TOKEN in the environment. The token is never
// printed or written. Rotate the old leaked token before any live run.
// The export file is the Admin API shape: { "products": [...], "customers": [...] } (either key may be missing).
import { args, database, readJson, report, slugify, stripHtml } from './import-lib.mjs';

const TYPES = [
  [/hood/i, 'hoodie'], [/crew ?neck|sweatshirt/i, 'crewneck'], [/long[ -]?sleeve/i, 'long-sleeve'], [/polo/i, 'polo'], [/jacket|windbreaker|bomber/i, 'jacket'],
  [/snap ?back/i, 'hat-snapback'], [/fitted (cap|hat)|flexfit/i, 'hat-fitted'], [/dad (cap|hat)|cap|hat|beanie|toque/i, 'hat-dad'], [/tote|bag/i, 'tote-bag'],
  [/t-?shirt|tee\b|tees\b/i, 't-shirt'], [/mug|pen|sticker|bottle|promo|lanyard|keychain/i, 'promo']
];
export const typeOf = (p) => { const hay = `${p.product_type ?? ''} ${p.title ?? ''} ${(Array.isArray(p.tags) ? p.tags.join(' ') : p.tags) ?? ''}`; return TYPES.find(([re]) => re.test(hay))?.[1] ?? null; };

/** One Shopify product as a Zillions product, or the reason it is left out. */
export function mapProduct(p) {
  const slug = slugify(p.handle || p.title);
  if (!slug || slug.length < 2) return { skip: 'no handle or title' };
  const product_type = typeOf(p);
  if (!product_type) return { skip: `no matching product type (Shopify type "${p.product_type ?? ''}")` };
  const options = (p.options ?? []).map((o) => String(o.name ?? '').toLowerCase());
  const ci = options.findIndex((n) => /colou?r/.test(n)), si = options.findIndex((n) => /size/.test(n));
  const byColour = new Map();
  for (const v of p.variants ?? []) {
    const colour = ci >= 0 ? String(v[`option${ci + 1}`] ?? 'One colour') : 'One colour';
    const size = si >= 0 ? String(v[`option${si + 1}`] ?? 'One size') : 'One size';
    const row = byColour.get(colour) ?? { color: colour, color_hex: '', sizes: [], images: [] };
    if (!row.sizes.includes(size)) row.sizes.push(size);
    const img = (p.images ?? []).find((i) => i.id && i.id === v.image_id)?.src;
    if (img && !row.images.includes(img)) row.images.push(img);
    byColour.set(colour, row);
  }
  const variants = [...byColour.values()];
  if (variants.length === 0) return { skip: 'no variants' };
  const first = (p.images ?? [])[0]?.src;
  // a colour never borrows another colour's picture; the first picture is used only when no colour has its own
  if (first && !variants.some((v) => v.images.length > 0)) for (const v of variants) v.images.push(first);
  const prices = (p.variants ?? []).map((v) => Number(v.price)).filter((n) => Number.isFinite(n) && n >= 0);
  if (prices.length === 0) return { skip: 'no price' };
  return { product: { slug, name: String(p.title ?? '').trim().slice(0, 200), description: stripHtml(p.body_html).slice(0, 4000), product_type, brand: String(p.vendor ?? '').slice(0, 100),
    variants, base_price: Math.min(...prices).toFixed(2), is_active: (p.status ?? 'active') === 'active' } };
}

/** A Shopify customer, kept only with an email address. Marketing consent is carried only when Shopify recorded it. */
export function mapCustomer(c) {
  const email = String(c.email ?? '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { skip: 'no email address' };
  const consent = c.email_marketing_consent?.state === 'subscribed' || c.accepts_marketing === true;
  return { customer: { email, name: [c.first_name, c.last_name].filter(Boolean).join(' ').trim() || null, phone: c.phone ?? c.default_address?.phone ?? null, marketing: consent } };
}

async function live(kind, limit) {
  const store = process.env.SHOPIFY_STORE, token = process.env.SHOPIFY_ADMIN_TOKEN;
  if (!store || !token || !/^[a-z0-9-]+\.myshopify\.com$/.test(store)) { console.error('--live needs SHOPIFY_STORE (name.myshopify.com) and SHOPIFY_ADMIN_TOKEN in the environment'); process.exit(2); }
  const out = []; let url = `https://${store}/admin/api/2025-01/${kind}.json?limit=250`;
  while (url && out.length < limit) {
    const r = await fetch(url, { headers: { 'x-shopify-access-token': token }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) { console.error(`Shopify answered ${r.status} for ${kind}`); process.exit(1); }
    out.push(...((await r.json())[kind] ?? []));
    url = /<([^>]+)>;\s*rel="next"/.exec(r.headers.get('link') ?? '')?.[1] ?? null;
  }
  return out;
}

async function main() {
  const o = args();
  if (!o.file && !o.live) { console.error('give --file <export.json> or --live'); process.exit(2); }
  const src = o.file ? readJson(o.file) : { products: await live('products', o.limit), customers: await live('customers', o.limit) };
  const products = (src.products ?? []).slice(0, o.limit).map((p) => ({ handle: p.handle ?? p.title, ...mapProduct(p) }));
  const customers = (src.customers ?? []).slice(0, o.limit).map(mapCustomer);
  const okP = products.filter((p) => p.product), okC = customers.filter((c) => c.customer);
  report(o.apply ? 'Shopify import' : 'Shopify import (dry run: nothing is written)', {
    'products read': products.length, 'products to import': okP.length, 'products left out': products.filter((p) => p.skip).map((p) => `${p.handle}: ${p.skip}`),
    'by type': Object.entries(okP.reduce((m, p) => ({ ...m, [p.product.product_type]: (m[p.product.product_type] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(', ') || 'none',
    'customers read': customers.length, 'customers to import': okC.length, 'customers with marketing consent': okC.filter((c) => c.customer.marketing).length, 'customers left out (no email)': customers.length - okC.length });
  if (!o.apply) { console.log('\nRun again with --apply to write.'); return; }
  const db = await database();
  let created = 0, updated = 0, failed = [];
  for (const p of okP) { try { if ((await db.call('product_import', p.product)) === 'created') created++; else updated++; } catch (e) { failed.push(`${p.product.slug}: ${e.message}`); } }
  let people = 0;
  for (const c of okC) { try { await db.call('customer_import', c.customer); people++; } catch (e) { failed.push(`customer: ${e.message}`); } }
  await db.end();
  report('Written', { 'products created': created, 'products updated': updated, 'customers': people, failed });
  if (failed.length) process.exit(1);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
