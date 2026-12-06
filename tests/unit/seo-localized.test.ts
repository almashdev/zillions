import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";
import { ALIASES, addressable, basePaths, coreCount, coreFiles, coreUrl, resolveFull, forPaths } from "@/lib/seo/localized";
import { placeIndex } from "@/lib/seo/places";
import { USE_CASES } from "@/lib/seo/usecases";

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
// a fixed pseudo-random walk, so a failure names the same address on every run
let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const bases = basePaths(); const idx = placeIndex();
const sample = Array.from({ length: 4000 }, () => {
  const b = bases[rnd(bases.length)]!; const p = idx.all[rnd(idx.all.length)]!; const u = rnd(3) === 0 ? USE_CASES[rnd(USE_CASES.length)]! : null;
  return `${b}${u && !b.startsWith("/for/") ? `/for/${u.slug}` : ""}/in/${p.slug}`;
});

describe("place, use-case and synonym pages (REQ-028)", () => {
  test("the place tables hold every country, state and city of the data", () => {
    expect(idx.countries.length).toBe(250); expect(idx.regions.length).toBeGreaterThan(5000); expect(idx.all.length).toBeGreaterThan(170000);
    expect(idx.bySlug.get("toronto-on-ca")?.regionName).toBe("Ontario"); expect(idx.bySlug.get("ontario-ca")?.kind).toBe("region");
  });
  test("neighbourhoods are places under their city and their pages say so", () => {
    const n = idx.all.filter((p) => p.kind === "neighbourhood"); expect(n.length).toBeGreaterThan(25000); expect(n.filter((p) => p.cc === "CA").length).toBeGreaterThan(1500);
    const hood = n.find((p) => p.cc === "CA" && !p.pop)!; const r = resolveFull(`/brands/gildan/hoodies/embroidery/in/${hood.slug}`)!;
    expect(r.index).toBe(false); expect(r.page.h1).toContain(hood.name); expect(idx.bySlug.get(hood.parent!)?.kind).toBe("city");
    const big = n.find((p) => p.cc === "CA" && p.pop)!; expect(idx.core).toContain(big); expect(resolveFull(`/brands/gildan/hoodies/in/${big.slug}`)!.index).toBe(true);
    const small = n.find((p) => p.cc === "CA" && !p.pop)!; expect(idx.core).not.toContain(small); expect(resolveFull(`/brands/gildan/hoodies/in/${small.slug}`)!.index).toBe(false);
  });
  test("every sampled address resolves with a title and description within the limits and no long dash", () => {
    let valid = 0;
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; valid++; expect(checkMeta({ title: r.page.title, description: r.page.description }, SITE.titleSuffix), a).toEqual([]); expect(JSON.stringify(r.page), a).not.toMatch(DASH); }
    expect(valid).toBeGreaterThan(sample.length * 0.5);
  });
  test("a long method name is never cut in a title (screen printing stays whole)", () => {
    const page = resolveFull("/brands/forever-21/hoodies/screen-printing/in/manitoba-ca")?.page;
    expect(page?.title).toMatch(/Screen Printing/i);
    expect(page?.title.length).toBeLessThanOrEqual(49);
  });

  test("sampled titles and descriptions are unique", () => {
    const seen = new Map<string, string>(); const dup: string[] = [];
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; for (const k of [r.page.title, r.page.description]) { const prev = seen.get(k); if (prev && prev !== r.page.path) dup.push(`${prev} = ${r.page.path}`); seen.set(k, r.page.path); } }
    expect(dup.slice(0, 5)).toEqual([]);
  });
  test("the long tail is noindex and the core is indexed", () => {
    const base = "/brands/gildan/hoodies/embroidery";
    expect(resolveFull(base)!.index).toBe(true);
    expect(resolveFull(`${base}/in/ontario-ca`)!.index).toBe(true);
    expect(resolveFull(`${base}/in/toronto-on-ca`)!.index).toBe(true);
    expect(resolveFull(`${base}/in/paris-idf-fr`)?.index ?? resolveFull(`${base}/in/${idx.all.find((p) => p.cc === "FR" && p.kind === "city")!.slug}`)!.index).toBe(false);
    expect(resolveFull(`${base}/for/team-uniforms/in/toronto-on-ca`)!.index).toBe(false);
  });
  test("non-Canadian places say shipping is coming soon and Canadian places quote the shipping price", () => {
    const us = resolveFull(`/brands/gildan/hoodies/in/${idx.all.find((p) => p.cc === "FR" && p.kind === "city")!.slug}`)!.page;
    expect(us.lead).toContain("coming soon"); const usa = resolveFull("/brands/gildan/hoodies/in/new-york-city-ny-us")!; expect(usa.index).toBe(true); expect(usa.page.lead).not.toContain("coming soon"); expect(usa.page.lead).toContain("Canadian dollars"); const ca = resolveFull("/brands/gildan/hoodies/in/toronto-on-ca")!.page; expect(ca.lead).toContain("flat"); expect(ca.lead).not.toContain("coming soon");
  });
  test("synonyms are their own addresses and keep the method's facts", () => {
    expect(ALIASES.size).toBeGreaterThan(20); const [slug, a] = [...ALIASES][0]!;
    const r = resolveFull(`/decoration/${slug}`)!; expect(r.index).toBe(false); expect(r.page.path).toBe(`/decoration/${slug}`); expect(r.page.faqs[0]!.question).toContain(a.method.short);
  });
  test("an invalid use case, product pair, place or mixed synonyms is not a page", () => {
    expect(resolveFull("/brands/gildan/hoodies/for/nope")).toBeNull(); expect(resolveFull("/brands/gildan/hoodies/in/not-a-place")).toBeNull();
    expect(resolveFull("/brands/atc/snapback-hats/for/bands-and-music/in/toronto-on-ca")).not.toBeNull();
    expect(resolveFull("/brands/gildan/long-sleeve-shirts/for/restaurants")).toBeNull();
  });
  test("the core sitemap decodes to indexed, resolvable addresses and fits its files", () => {
    expect(coreCount()).toBe(bases.length * idx.core.length); expect(coreFiles()).toBe(Math.ceil(coreCount() / 50000));
    for (const i of [0, 1, 777, coreCount() - 1, Math.floor(coreCount() / 2)]) { const r = resolveFull(coreUrl(i)); expect(r, coreUrl(i)).not.toBeNull(); expect(r!.index, coreUrl(i)).toBe(true); }
    expect(forPaths().length).toBeGreaterThan(100);
  });
  test("the grammar addresses billions of pages", () => { const a = addressable(); expect(a.total).toBeGreaterThan(1_000_000_000); console.log("addressable", a); });
});
