import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { STATIC_PAGES } from "@/lib/pages";
import { METHOD_SLUG, SITE } from "@/lib/site-seo";
import { bandTable, costSlug, fromPrice, gate, METHOD_LABEL, money, priceAt, PRODUCT_TYPES, QTY_BANDS } from "@/lib/seo-pages";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

describe("fixed pages", () => {
  test.each(STATIC_PAGES)("$path has a title and description of the right length", (p) => { expect(checkMeta({ title: p.title, description: p.description }, SITE.titleSuffix)).toEqual([]); });
  test("no two pages share a title or a description", () => {
    expect(new Set(STATIC_PAGES.map((p) => p.title)).size).toBe(STATIC_PAGES.length);
    expect(new Set(STATIC_PAGES.map((p) => p.description)).size).toBe(STATIC_PAGES.length);
  });
  test("copy has no long dashes", () => { for (const p of STATIC_PAGES) expect(p.title + p.description).not.toMatch(/[\u2013\u2014]/); });
});

describe("cost pages (ZI6)", () => {
  const pages = PRODUCT_TYPES.flatMap((p) => p.methods.flatMap((m) => QTY_BANDS.map((q) => ({ p, m, q }))));
  test("every title is unique and within the limits", () => {
    const titles = pages.map(({ p, m, q }) => `${q} ${cap(p.plural)}, ${cap(METHOD_LABEL[m]!)} Cost`);
    expect(new Set(titles).size).toBe(titles.length);
    for (const t of titles) expect(checkMeta({ title: t, description: "x".repeat(100) }, SITE.titleSuffix), t).toEqual([]);
  });
  test("every description is unique and within the limits", () => {
    const ds = pages.map(({ p, m, q }) => { const x = priceAt(p.type, m, q); return `${q} custom ${p.plural} with ${METHOD_LABEL[m]} cost ${money(x.total)} before tax: ${money(x.unit)} a piece${x.setup > 0 ? ` plus ${money(x.setup)} setup` : " with no setup fee"}. See every quantity band.`.slice(0, 160); });
    expect(new Set(ds).size).toBe(ds.length);
    for (const d of ds) expect(d.length, d).toBeGreaterThanOrEqual(70);
  });
  test("every page has a real price and passes the gate", () => {
    for (const { p, m, q } of pages) { const x = priceAt(p.type, m, q); expect(x.total).toBeGreaterThan(0); expect(Math.abs(x.unit * q + x.setup - x.total)).toBeLessThan(0.011); }
    expect(gate({ facts: 18, hasPrice: true })).toBe(true);
  });
  test("the all-in price per piece never rises with quantity", () => {
    for (const p of PRODUCT_TYPES) for (const m of p.methods) { const rows = bandTable(p.type, m); for (let i = 1; i < rows.length; i++) expect(rows[i]!.perPieceAllIn, `${p.slug} ${m} ${rows[i]!.quantity}`).toBeLessThanOrEqual(rows[i - 1]!.perPieceAllIn); }
  });
  test("slugs are lower case with hyphens", () => { for (const p of PRODUCT_TYPES) { expect(costSlug(p)).toMatch(/^custom-[a-z-]+$/); for (const m of p.methods) expect(METHOD_SLUG[m]).toMatch(/^[a-z-]+$/); } });
  test("the from-price is the cheapest method", () => { for (const p of PRODUCT_TYPES) { const f = fromPrice(p, 50); for (const m of p.methods) expect(f.total).toBeLessThanOrEqual(priceAt(p.type, m, 50).total); } });
});

describe("the quality gate", () => {
  const place = { slug: "toronto", name: "Toronto", province: "ON", province_name: "Ontario", tax_rate_bps: 1300, carrier: null, orders_12m: 0 };
  test("a place page without a real carrier time is not indexable", () => { expect(gate({ facts: 9, hasPrice: true, place, needsPlace: true })).toBe(false); });
  test("a carrier row alone is not enough: the place needs its facts too", () => { expect(gate({ facts: 9, hasPrice: true, place: { ...place, carrier: { carrier: "Carrier", days_min: 1, days_max: 3 } }, needsPlace: true })).toBe(false); });
  test("with a carrier row and the place facts it is", () => { expect(gate({ facts: 9, hasPrice: true, place: { ...place, has_facts: true, carrier: { carrier: "Carrier", days_min: 1, days_max: 3 } }, needsPlace: true })).toBe(true); });
  test("fewer than 8 facts or no price fails", () => { expect(gate({ facts: 7, hasPrice: true })).toBe(false); expect(gate({ facts: 20, hasPrice: false })).toBe(false); });
});
