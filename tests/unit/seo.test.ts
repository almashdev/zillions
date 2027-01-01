import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { answerProblems } from "@almash/kit/answers";
import { answers } from "@/lib/answers";
import { STATIC_PAGES } from "@/lib/pages";
import { METHOD_SLUG, SITE } from "@/lib/site-seo";
import { bandTable, costSlug, fromPrice, METHOD_LABEL, money, priceAt, PRODUCT_TYPES, QTY_BANDS } from "@/lib/seo-pages";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

describe("fixed pages", () => {
  test.each(STATIC_PAGES)("$path has a title and description of the right length", (p) => { expect(checkMeta({ title: p.title, description: p.description }, SITE.titleSuffix)).toEqual([]); });
  test("no two pages share a title or a description", () => {
    expect(new Set(STATIC_PAGES.map((p) => p.title)).size).toBe(STATIC_PAGES.length);
    expect(new Set(STATIC_PAGES.map((p) => p.description)).size).toBe(STATIC_PAGES.length);
  });
  test("copy has no long dashes", () => { for (const p of STATIC_PAGES) expect(p.title + p.description).not.toMatch(/[\u2013\u2014]/); });
});

describe("answer pages (almash REQ-152)", () => {
  test("ten, each with a whole answer, its facts and a way to act, and no title of a fixed page", () => {
    expect(answers()).toHaveLength(10); expect(answerProblems(SITE, answers())).toEqual([]);
    expect(STATIC_PAGES.filter((p) => answers().some((a) => a.title === p.title))).toEqual([]);
  });
  test("no price is missing", () => { expect(JSON.stringify(answers())).not.toMatch(/NaN|undefined|\$0\.00/); });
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
  test("every page has a real price", () => {
    for (const { p, m, q } of pages) { const x = priceAt(p.type, m, q); expect(x.total).toBeGreaterThan(0); expect(Math.abs(x.unit * q + x.setup - x.total)).toBeLessThan(0.011); }
  });
  test("the all-in price per piece never rises with quantity", () => {
    for (const p of PRODUCT_TYPES) for (const m of p.methods) { const rows = bandTable(p.type, m); for (let i = 1; i < rows.length; i++) expect(rows[i]!.perPieceAllIn, `${p.slug} ${m} ${rows[i]!.quantity}`).toBeLessThanOrEqual(rows[i - 1]!.perPieceAllIn); }
  });
  test("slugs are lower case with hyphens", () => { for (const p of PRODUCT_TYPES) { expect(costSlug(p)).toMatch(/^custom-[a-z-]+$/); for (const m of p.methods) expect(METHOD_SLUG[m]).toMatch(/^[a-z-]+$/); } });
  test("the from-price is the cheapest method", () => { for (const p of PRODUCT_TYPES) { const f = fromPrice(p, 50); for (const m of p.methods) expect(f.total).toBeLessThanOrEqual(priceAt(p.type, m, 50).total); } });
});
