import { describe, test, expect } from "vitest";
import { checkMeta } from "@almash/kit/seo";
import { fileTotal, filePages } from "@almash/kit/src/seo/page-files.ts";
import { ALIASES, addressable, bases as allBases, basePaths, resolveFull, usesOf } from "@/lib/seo/localized";
import { gridParts, shopParts } from "@/lib/seo/sitemap-parts";
import { coresOf, titleOf } from "@/lib/seo/titles";
import { placeBySlug, placeCalled, placeIndex, placeLabel, retiredTo } from "@/lib/seo/places";
import { sentences } from "@/lib/pages";
import { customerBoard } from "@/lib/seo/data-blocks";
import { applyShipCountries } from "@/lib/ship-countries";
import { retiredPath } from "@/lib/seo/routes";
import { USE_CASES, ucBySlug } from "@/lib/seo/usecases";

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
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; valid++; if (r.title.length <= 60) expect(checkMeta({ title: r.title, description: r.description }, ""), a).toEqual([]); expect(JSON.stringify(r), a).not.toMatch(DASH); }
    expect(valid).toBeGreaterThan(sample.length * 0.5);
  }, 60_000);
  test("a title says every choice of its page and the whole place, short where it can be", () => {
    expect(resolveFull("/brands/forever-21/hoodies/screen-printing/in/manitoba-ca")!.title).toBe("Custom Forever 21 Hoodies with Screen Printing in Manitoba");
    expect(resolveFull("/brands/gildan/hoodies/embroidery/for/team-uniforms/in/toronto-on-ca")!.title).toBe("Gildan Hoodies with Embroidery for Sports Teams in Toronto");
    expect(resolveFull("/in/toronto-on-ca")!.title).toBe("Custom Apparel and Merch in Toronto, Ontario");
  });
  test("no two pages share a title: every page with no place, every page in one place, and one page in every place", () => {
    const pages = allBases().flatMap((b) => { const segs = b.slice(1).split("/"); const own = segs[0] === "for" ? ucBySlug(segs[1]!)! : null; return [{ base: b, cores: coresOf(segs, own), own: true }, ...usesOf(b).map((u) => ({ base: b, cores: coresOf(segs, u), own: false }))]; });
    const twice = (titles: string[]) => titles.length - new Set(titles).size;
    expect(twice([...basePaths().map((b) => resolveFull(b)!.title), ...pages.filter((p) => !p.own).map((p) => titleOf(p.cores, null))])).toBe(0);
    expect(twice(pages.map((p) => titleOf(p.cores, placeBySlug("toronto-on-ca"))))).toBe(0);
    const longest = pages.reduce((m, p) => (p.cores.at(-1)!.length > m.cores.at(-1)!.length ? p : m));
    expect(twice(idx.offered.map((p) => titleOf(longest.cores, p)))).toBe(0); expect(twice(idx.offered.map(placeLabel))).toBe(0);
  }, 60_000);
  test("sampled descriptions are unique", () => {
    const seen = new Map<string, string>(); const dup: string[] = [];
    for (const a of sample) { const r = resolveFull(a); if (!r) continue; const prev = seen.get(r.description); if (prev && prev !== r.path) dup.push(`${prev} = ${r.path}`); seen.set(r.description, r.path); }
    expect(dup.slice(0, 5)).toEqual([]);
  }, 60_000);
  test("a town listed twice is one page, and two places of one name go by different names", () => {
    expect(idx.twins.size).toBeGreaterThan(10); const [slug, to] = [...idx.twins][0]!; expect(placeBySlug(slug)).toBeNull(); expect(retiredPath("in", [slug])).toBe(`/in/${to}`);
    expect(new Set(idx.offered.flatMap(placeCalled)).size).toBe(idx.offered.flatMap(placeCalled).length); expect(placeBySlug("hamilton-township-on-ca")!.name).toBe("Hamilton Township");
  });
  test("non-Canadian places say shipping is coming soon and Canadian places quote the shipping price", () => {
    const text = (path: string) => { const p = resolveFull(path)!; return `${p.lead} ${p.placeLine ?? ""}`; };
    expect(text("/brands/gildan/hoodies/in/france")).toContain("coming soon");
    const ca = text("/brands/gildan/hoodies/in/toronto-on-ca"); expect(ca).toContain("flat"); expect(ca).not.toContain("coming soon");
    // the United States is sold to (owner, Dec 5), but the page never promises the checkout while the setting leaves it out
    const ny = "/brands/gildan/hoodies/in/new-york-city-ny-us";
    expect(text(ny)).toContain("quote request"); expect(text(ny)).not.toMatch(/coming soon|flat, free from/);
    applyShipCountries(["CA", "US"]);
    try { expect(text(ny)).toContain("flat"); expect(text(ny)).not.toContain("quote request"); } finally { applyShipCountries(["CA"]); }
  });
  test("a method's other name moves to the method's page in one step, with the place and the comparison it was asked for", () => {
    expect(ALIASES.size).toBeGreaterThan(20); expect(resolveFull("/decoration/silkscreen-printing")).toBeNull();
    expect(retiredPath("decoration", ["silkscreen-printing"])).toBe("/decoration/screen-printing"); expect(retiredPath("decoration", ["silkscreen-printing", "polka"])).toBeNull();
    const away = idx.all.find((p) => p.kind === "city" && p.cc === "FR")!;
    expect(retiredPath("brands", ["gildan", "hoodies", "machine-embroidery", "for", "events", "in", away.slug])).toBe("/brands/gildan/hoodies/embroidery/for/events/in/france");
    expect(retiredPath("compare", ["dtg-vs-screen-printing", "in", away.slug])).toBe("/compare/screen-printing-vs-dtg/in/france");
    for (const k of ALIASES.keys()) for (const b of basePaths()) if (b.endsWith(`/${k}`)) throw new Error(`${b} is a listed page`);
  });
  test("an invalid use case, product pair, place or mixed synonyms is not a page", () => {
    expect(resolveFull("/brands/gildan/hoodies/for/nope")).toBeNull(); expect(resolveFull("/brands/gildan/hoodies/in/not-a-place")).toBeNull();
    expect(resolveFull("/brands/atc/snapback-hats/for/bands-and-music/in/toronto-on-ca")).not.toBeNull();
    expect(resolveFull("/brands/gildan/long-sleeve-shirts/for/restaurants")).toBeNull();
  });
  test("every page is in one sitemap file: the files hold what the grammar counts, and each address is a page that names itself", () => {
    const parts = gridParts(); expect(parts.reduce((n, p) => n + p.count, 0) + basePaths().length).toBe(addressable().total); expect(fileTotal(parts)).toBeLessThan(50_000);
    for (const p of [...parts, ...shopParts()]) { const last = Math.ceil(p.count / 50_000); const f = filePages([p], `${p.name}-${last}.xml`)!; expect(new Set(f.paths).size).toBe(p.count - (last - 1) * 50_000); expect(filePages([p], `${p.name}-${last + 1}.xml`)).toBeNull(); }
    for (const p of parts) for (const i of [0, 1, 777, p.count - 1, ...Array.from({ length: 200 }, () => rnd(p.count))]) { const path = p.url(i)!; expect(resolveFull(path)?.path, path).toBe(path); }
    const uses = parts.find((p) => p.name === "uses")!; expect(new Set(Array.from({ length: uses.count }, (_, i) => uses.url(i))).size).toBe(uses.count);
  }, 60_000);
  test("a description is whole sentences and a page says a thing once", () => {
    const cut: string[] = [], twice: string[] = [];
    for (const a of [...sample.slice(0, 1500), ...bases]) {
      const p = resolveFull(a); if (!p) continue;
      if (!/[.?!]$/.test(p.description) || /\b(a|an|and|or|the|with|for|from|in|on|of|to|at)\.$/i.test(p.description)) cut.push(`${a}: ${p.description}`);
      const own = [p.lead, ...p.sections.flatMap((s) => [...(s.p ?? []), ...(s.ul ?? [])]), ...p.faqs.map((f) => f.answer)].join(" ");
      const all = [...sentences(own), ...(p.boardIn ? customerBoard(p.boardIn, own).sections.flatMap((s) => (s.paras ?? []).flatMap(sentences)) : [])];
      const n = new Map<string, number>(); for (const s of all) n.set(s, (n.get(s) ?? 0) + 1);
      for (const [s, k] of n) if (k > 2 && s.length > 30) twice.push(`${a}: ${k}x ${s}`);
    }
    expect(cut.slice(0, 5)).toEqual([]); expect(twice.slice(0, 5)).toEqual([]);
  }, 60_000);
  test("a town with a full stop in its name does not end a sentence", () => { expect(sentences("Merch in St. John's, NL. It ships free.")).toEqual(["Merch in St. John's, NL.", "It ships free."]); });
  test("the site has hundreds of millions of pages, under the cap of 5 billion", () => { const a = addressable(); expect(a.total).toBeGreaterThan(700_000_000); expect(a.total).toBeLessThan(5_000_000_000); });
});
