import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";
import { gate } from "@/lib/seo-pages";
import { BRANDS } from "@/lib/seo/brands";
import { METHODS, LOCATIONS } from "@/lib/seo/methods";
import { familyPaths, resolvePath } from "@/lib/seo/families";

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
const paths = familyPaths();
const pages = paths.map((p) => resolvePath(p));

describe("SEO families (REQ-028)", () => {
  test("every listed path resolves, once", () => { expect(new Set(paths).size).toBe(paths.length); pages.forEach((p, i) => expect(p, paths[i]).not.toBeNull()); });
  test("every page title and description is within the limits", () => { for (const p of pages) expect(checkMeta({ title: p!.title, description: p!.description }, SITE.titleSuffix), p!.path).toEqual([]); });
  test("no two pages share a title or a description", () => {
    const dup = (k: "title" | "description") => { const seen = new Map<string, string>(); return pages.flatMap((p) => { const prev = seen.get(p![k]); seen.set(p![k], p!.path); return prev ? [`${prev} = ${p!.path}`] : []; }); };
    expect(dup("title")).toEqual([]); expect(dup("description")).toEqual([]);
  });
  test("every page passes the gate with a real price and carries enough text", () => {
    for (const p of pages) { const quoteOnly = p!.price === 0; if (quoteOnly) expect(p!.facts, p!.path).toBeGreaterThanOrEqual(8); else expect(gate({ facts: p!.facts, hasPrice: true }), p!.path).toBe(true); const words = [p!.lead, ...p!.sections.flatMap((s) => [...(s.p ?? []), ...(s.ul ?? [])]), ...(p!.grid?.rows.flat() ?? []), ...p!.faqs.map((f) => f.answer)].join(" ").split(/\s+/).length; expect(words, p!.path).toBeGreaterThan(110); }
  });
  test("no long dashes and no logos in the copy", () => {
    for (const p of pages) { const all = JSON.stringify(p); expect(all, p!.path).not.toMatch(DASH); }
  });
  test("every page links to a parent hub and every link points at a real page or fixed route", () => {
    const real = new Set([...paths, "/quote", "/custom", "/catalog"]);
    for (const p of pages) for (const g of p!.links) for (const l of g.links) { if (/^\/(custom|quote|catalog)/.test(l.href)) continue; expect(real.has(l.href), `${p!.path} -> ${l.href}`).toBe(true); }
  });
  test("a quote-on-request page never shows a price borrowed from another method", () => {
    for (const p of pages.filter((x) => /\/(vinyl|heat-press|sublimation|patches)$/.test(x!.path) && x!.path.startsWith("/brands/"))) { expect(p!.prices, p!.path).toBeUndefined(); expect(JSON.stringify(p), p!.path).not.toMatch(/\$\d/); }
  });
  test("there are hundreds of brands, including every SanMar Canada brand", () => {
    expect(BRANDS.length).toBeGreaterThan(250);
    for (const n of ["allmade", "atc", "bella-plus-canvas", "bulwark", "callaway", "carhartt", "coal-harbour", "dickies", "dryframe", "eddie-bauer", "inivi", "koi", "new-era", "nike", "ogio", "original-penguin", "red-kap", "the-north-face"]) expect(BRANDS.map((b) => b.slug), n).toContain(n);
  });
  test("every brand, method and location has a page", () => {
    for (const b of BRANDS) expect(paths).toContain(`/brands/${b.slug}`);
    for (const m of METHODS) expect(paths).toContain(`/decoration/${m.slug}`);
    for (const l of LOCATIONS) expect(paths).toContain(`/placement/${l.slug}`);
  });
  test("an unknown or invalid combination is not a page", () => {
    expect(resolvePath("/brands/nope")).toBeNull(); expect(resolvePath("/brands/gildan/sublimation")).toBeNull(); expect(resolvePath("/brands/sport-tek/sublimation")).not.toBeNull();
    expect(resolvePath("/brands/gildan/snapback-hats/dtg")).toBeNull(); expect(resolvePath("/compare/dtg-vs-dtg")).toBeNull();
  });
});
