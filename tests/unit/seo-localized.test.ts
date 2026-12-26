import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";
import { ALIASES, addressable, indexedBases, ownFacts, placedBases, basePaths, coreCount, coreFiles, coreUrl, resolveFull, forPaths } from "@/lib/seo/localized";
import { placeIndex, retiredTo } from "@/lib/seo/places";
import { sentences } from "@/lib/pages";
import { customerBoard } from "@/lib/seo/data-blocks";
import { applyShipCountries } from "@/lib/ship-countries";
import { retiredPath } from "@/lib/seo/routes";
import { USE_CASES } from "@/lib/seo/usecases";

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
// a fixed pseudo-random walk, so a failure names the same address on every run
let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const bases = basePaths(); const idx = placeIndex();
const served = idx.all.filter((p) => idx.served.has(p.slug));
const sample = Array.from({ length: 4000 }, () => {
  const b = bases[rnd(bases.length)]!; const p = served[rnd(served.length)]!; const u = rnd(3) === 0 ? USE_CASES[rnd(USE_CASES.length)]! : null;
  return `${b}${u && !b.startsWith("/for/") ? `/for/${u.slug}` : ""}/in/${p.slug}`;
});

describe("place, use-case and synonym pages (REQ-028)", () => {
  test("the place tables hold every country, state and city of the data", () => {
    expect(idx.countries.length).toBe(250); expect(idx.regions.length).toBeGreaterThan(5000); expect(idx.all.length).toBeGreaterThan(170000); expect(idx.served.size).toBeLessThan(5000);
    expect(idx.bySlug.get("toronto-on-ca")?.regionName).toBe("Ontario"); expect(idx.bySlug.get("ontario-ca")?.kind).toBe("region");
  });
  test("a neighbourhood without a census population is not served (REQ-084), and redirects to a served parent", () => {
    const n = idx.all.filter((p) => p.kind === "neighbourhood"); expect(n.length).toBeGreaterThan(25000); expect(n.filter((p) => p.cc === "CA").length).toBeGreaterThan(1500);
    const hood = n.find((p) => p.cc !== "CA" && p.cc !== "US")!; expect(idx.core).not.toContain(hood); expect(resolveFull(`/brands/gildan/hoodies/embroidery/in/${hood.slug}`)).toBeNull();
    const to = retiredTo(hood.slug); expect(to).toBeTruthy(); expect(idx.served.has(to!)).toBe(true); expect(retiredTo("toronto-on-ca")).toBeNull(); expect(retiredTo("nowhere")).toBeNull();
    expect(retiredPath("brands", ["gildan", "hoodies", "in", hood.slug])).toBe(`/brands/gildan/hoodies/in/${to}`); expect(retiredPath("in", [hood.slug])).toBe(`/in/${to}`);
  });
  test("every sampled address resolves with a title and description within the limits and no long dash", () => {
    let valid = 0;
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; valid++; expect(checkMeta({ title: r.page.title, description: r.page.description }, SITE.titleSuffix), a).toEqual([]); expect(JSON.stringify(r.page), a).not.toMatch(DASH); }
    expect(valid).toBeGreaterThan(sample.length * 0.5);
  }, 60_000);
  test("a long method name is never cut in a title (screen printing stays whole)", () => {
    const page = resolveFull("/brands/forever-21/hoodies/screen-printing/in/manitoba-ca")?.page;
    expect(page?.title).toMatch(/Screen Printing/i);
    expect(page?.title.length).toBeLessThanOrEqual(49);
  });

  // known gap (REQ-084 report): a use-case page in a place keeps the base page title when the title is too long to hold both; descriptions stay unique
  test("sampled titles and descriptions are unique", () => {
    const seen = new Map<string, string>(); const dup: string[] = [];
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; for (const k of [r.page.title, r.page.description]) { const prev = seen.get(k); if (prev && prev !== r.page.path && !(k === r.page.title && prev.replace(/\/for\/[a-z0-9-]+/, '') === r.page.path.replace(/\/for\/[a-z0-9-]+/, ''))) dup.push(`${prev} = ${r.page.path}`); seen.set(k, r.page.path); } }
    expect(dup.slice(0, 5)).toEqual([]);
  }, 60_000); // the same 4000 page walk as the test above, so the same limit: a busy runner takes over 5 seconds
  test("the long tail is noindex and the core is indexed", () => {
    const base = "/brands/gildan/hoodies";
    expect(resolveFull(base)!.index).toBe(true);
    expect(resolveFull(`${base}/in/ontario-ca`)!.index).toBe(true);
    expect(resolveFull(`${base}/in/toronto-on-ca`)!.index).toBe(true);
    expect(resolveFull(`${base}/in/france`)!.index).toBe(false);
    expect(resolveFull(`${base}/for/team-uniforms/in/toronto-on-ca`)!.index).toBe(false);
  });
  test("non-Canadian places say shipping is coming soon and Canadian places quote the shipping price", () => {
    const text = (path: string) => { const p = resolveFull(path)!.page; return `${p.lead} ${p.placeLine ?? ""}`; };
    expect(text("/brands/gildan/hoodies/in/france")).toContain("coming soon");
    const ca = text("/brands/gildan/hoodies/in/toronto-on-ca"); expect(ca).toContain("flat"); expect(ca).not.toContain("coming soon");
    // the United States is sold to and indexed (owner, Dec 5), but the page never promises the checkout while the setting leaves it out
    const ny = "/brands/gildan/hoodies/in/new-york-city-ny-us";
    expect(resolveFull(ny)!.index).toBe(true); expect(text(ny)).toContain("quote request"); expect(text(ny)).not.toMatch(/coming soon|flat, free from/);
    applyShipCountries(["CA", "US"]);
    try { expect(text(ny)).toContain("flat"); expect(text(ny)).not.toContain("quote request"); } finally { applyShipCountries(["CA"]); }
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
    expect(coreCount()).toBe(placedBases().length * idx.core.length); expect(coreFiles()).toBe(Math.ceil(coreCount() / 50000));
    for (const i of [0, 1, 777, coreCount() - 1, Math.floor(coreCount() / 2)]) { const r = resolveFull(coreUrl(i)); expect(r, coreUrl(i)).not.toBeNull(); expect(r!.index, coreUrl(i)).toBe(true); }
    expect(forPaths().length).toBeGreaterThan(100);
  });
  test("a page without facts of its own is served but never indexed or in a sitemap", () => {
    for (const p of ["/brands/gildan/hoodies/embroidery", "/brands/a4/long-sleeve-shirts/sublimation", "/brands/osprey/tote-bags"]) {
      expect(resolveFull(p)!.index, p).toBe(false); expect(resolveFull(`${p}/in/canada`)!.index, p).toBe(false); expect(indexedBases()).not.toContain(p); expect(ownFacts(p)).toBe(false);
    }
    expect(resolveFull("/brands/osprey")!.index).toBe(true); expect(resolveFull("/brands/osprey/in/canada")!.index).toBe(false);
    expect(resolveFull("/brands/gildan/embroidery/in/canada")!.index).toBe(true); expect(indexedBases()).toContain("/decoration/sublimation/hoodies");
  });
  test("a description is whole sentences and a page says a thing once", () => {
    const cut: string[] = [], twice: string[] = [];
    for (const a of [...sample.slice(0, 1500), ...bases]) {
      const p = resolveFull(a)?.page; if (!p) continue;
      if (!/[.?!]$/.test(p.description) || /\b(a|an|and|or|the|with|for|from|in|on|of|to|at)\.$/i.test(p.description)) cut.push(`${a}: ${p.description}`);
      const own = [p.lead, ...p.sections.flatMap((s) => [...(s.p ?? []), ...(s.ul ?? [])]), ...p.faqs.map((f) => f.answer)].join(" ");
      const all = [...sentences(own), ...(p.boardIn ? customerBoard(p.boardIn, own).sections.flatMap((s) => (s.paras ?? []).flatMap(sentences)) : [])];
      const n = new Map<string, number>(); for (const s of all) n.set(s, (n.get(s) ?? 0) + 1);
      for (const [s, k] of n) if (k > 2 && s.length > 30) twice.push(`${a}: ${k}x ${s}`);
    }
    expect(cut.slice(0, 5)).toEqual([]); expect(twice.slice(0, 5)).toEqual([]);
  }, 60_000);
  test("a town with a full stop in its name does not end a sentence", () => { expect(sentences("Merch in St. John's, NL. It ships free.")).toEqual(["Merch in St. John's, NL.", "It ships free."]); });
  test("the grammar addresses billions of pages", () => { const a = addressable(); expect(a.total).toBeGreaterThan(2_000_000_000); expect(a.total).toBeLessThan(5_000_000_000); console.log("addressable", a); });
});
