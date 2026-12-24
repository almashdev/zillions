import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { footerGroups, menuFor, PRINT_SHOP_SIDE } from "@/features/layout/menu";
import { ART_CHECKLIST, checkArtwork } from "@/lib/artwork-check";
import { ARTS, GARMENTS, pickMethod } from "@/lib/method-picker";
import { STATIC_PAGES } from "@/lib/pages";
import { compareMethods, defaultSpec, FULL_COLOUR, nextBreak, quoteFor, screenBeatsDtf } from "@/lib/price-options";
import { prefillFromParams } from "@/lib/quote-form";
import { priceAt } from "@/lib/seo-pages";
import { LOCATIONS } from "@/lib/seo/methods";
import { placeIndex } from "@/lib/seo/places";
import { PRODUCT_TYPES } from "@/lib/site-seo";
import { retiredPath } from "@/lib/seo/routes";
import { viewOf } from "@/features/seo/Art";

const ROOT = join(__dirname, "../..");
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [`${dir}/${e.name}`] : []));
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
// the home page and the bundles page are rebuilt on another branch: drop them from this list when that lands
const REBUILT = new Set(["src/app/page.tsx", "src/app/bundles/page.tsx"]);

describe("public pages", () => {
  test("no picture is loaded from another site: the policy allows our own only", () => {
    expect(read("src/proxy.ts")).toContain("\"img-src 'self' data: blob:\"");
    const remote = /(?:<(?:Image|img)\b[^>]*?\bsrc=\{?["'`]|url\(["']?|\b(?:src|image|imageUrl|poster)\s*[:=]\s*\{?["'`])(https?:)?\/\/|https?:\/\/(?:images\.unsplash|picsum|placehold|via\.placeholder)/;
    expect(files("src").filter((f) => !REBUILT.has(f) && remote.test(read(f)))).toEqual([]);
  });
  test("customer copy says we print: no print shop behind the order, no building of our own, no made-up city or counts (REQ-082, REQ-014)", () => {
    const customer = files("src/app").filter((f) => !REBUILT.has(f) && !/src\/app\/(staff|shop|admin|app|api|internal|partner|po|investor|shops|for-print-shops|print-shops|shops-sitemaps)\//.test(f))
      .concat(files("src/lib/seo").filter((f) => !/shops|brands\.ts/.test(f)), files("src/features/services"), files("src/features/tools"), files("src/features/seo"), "src/features/layout/Footer.tsx", "src/features/site/faq.ts", "src/lib/site-seo.ts", "src/features/chat/brand.ts");
    const bad = /in-house|our (?:own )?(?:facility|floor|presses|warehouse)|production house|partner (?:print )?shop|hundreds of thousands|Toronto(?:'s|\\u2019s) source|(?:based|made|house|company) in (?:Toronto|Waterloo)|a Toronto company|from our (?:Toronto|Waterloo)/i;
    expect(customer.flatMap((f) => { const m = read(f).match(bad); return m ? [`${f}: ${m[0]}`] : []; })).toEqual([]);
  });
  test("no customer page links the print-shop side", () => {
    const linked = files("src/app").concat(files("src/features")).filter((f) => !/src\/app\/(staff|shop|admin|print-shops|for-print-shops|shops)\//.test(f) && !/src\/features\/(shop|staff|shops|admin)/.test(f)).filter((f) => /href=\{?["'`]\/(?:for-)?print-shops/.test(read(f)));
    expect(linked).toEqual([]);
  });
});

describe("menu and footer", () => {
  test("footer groups are short, name each address once and never the print-shop side", () => {
    for (const platform of [true, false]) {
      const groups = footerGroups(platform); const hrefs = groups.flatMap((g) => g.links.map(([, h]) => h));
      for (const g of groups) expect(g.links.length, g.title).toBeLessThanOrEqual(6);
      expect(new Set(hrefs).size).toBe(hrefs.length); expect(hrefs.filter((h) => PRINT_SHOP_SIDE.some((re) => re.test(h)))).toEqual([]);
    }
  });
  test("a menu group names an address once, and every tool is one click away", () => {
    const top = menuFor(true);
    for (const g of top) { const h = (g.children ?? []).map((c) => c.href); expect(new Set(h).size, g.label).toBe(h.length); }
    const all = new Set(top.flatMap((g) => [g.href, ...(g.children ?? []).map((c) => c.href)]));
    for (const p of STATIC_PAGES.filter((x) => x.path.startsWith("/tools/"))) expect(all.has(p.path), p.path).toBe(true);
  });
});

describe("price calculator", () => {
  test("opens on the price the tables print, for every product and method", () => {
    for (const p of PRODUCT_TYPES) for (const m of p.methods) for (const q of [12, 50, 1000]) expect(quoteFor(defaultSpec(p.type, m, q), m)!.each, `${p.type} ${m} ${q}`).toBe(priceAt(p.type, m, q).perPieceAllIn);
  });
  test("screen printing leaves the list past six colours; the list is cheapest first; the next break is cheaper", () => {
    const s = { ...defaultSpec("t-shirt", "screen_print"), colours: FULL_COLOUR }; const l = compareMethods(s);
    expect(l.some((r) => r.method === "screen_print")).toBe(false); expect(l.map((r) => r.total)).toEqual([...l.map((r) => r.total)].sort((a, b) => a - b));
    const one = defaultSpec("t-shirt", "screen_print", 50); expect(nextBreak(one, "screen_print")!.each).toBeLessThan(quoteFor(one, "screen_print")!.each);
  });
  test("the point where screen printing wins is a real crossing", () => {
    const from = screenBeatsDtf("t-shirt", 1)!; const at = (q: number, m: "screen_print" | "dtf") => quoteFor({ ...defaultSpec("t-shirt", "screen_print", q), colours: 1 }, m)!.total;
    expect(at(from, "screen_print")).toBeLessThan(at(from, "dtf")); expect(at(from - 1, "screen_print")).toBeGreaterThanOrEqual(at(from - 1, "dtf"));
  });
});

describe("method picker and artwork check", () => {
  test("every answer gives a method the garment can take, with a reason and a price", () => {
    for (const g of GARMENTS) for (const a of ARTS) for (const q of [1, 12, 50, 500]) {
      const r = pickMethod(g.key, a.key, q); expect(PRODUCT_TYPES.find((p) => p.type === g.type)!.methods, `${g.key} ${a.key}`).toContain(r.method);
      expect(r.why.length).toBeGreaterThan(30); expect(r.price.total).toBeGreaterThan(0); expect(r.other?.price.method).not.toBe(r.method);
    }
  });
  test("polyester never gets screen or DTG ink, and flat colours move to screens as the order grows", () => {
    for (const a of ARTS) expect(pickMethod("poly", a.key, 100).method).toBe("dtf");
    expect(pickMethod("cotton", "flat", 12).method).toBe("dtf"); expect(pickMethod("cotton", "flat", 250).method).toBe("screen_print");
  });
  test("a file is judged at the size it prints", () => {
    expect(checkArtwork("a.svg", null, null, 10).verdict).toBe("good"); expect(checkArtwork("a.png", 3000, 3000, 10).verdict).toBe("good");
    expect(checkArtwork("a.jpg", 1800, 900, 10).verdict).toBe("ok"); expect(checkArtwork("a.png", 400, 400, 10)).toMatchObject({ verdict: "low", sharpIn: 1.3 });
    expect(checkArtwork("a.docx", null, null, 10).verdict).toBe("unknown"); expect(ART_CHECKLIST.flatMap((s) => s.items).length).toBeGreaterThan(8);
  });
});

describe("quote links and places", () => {
  test("a link from a page fills the quote form, and nonsense does not", () => {
    const get = (q: string) => (k: string) => new URLSearchParams(q).get(k);
    expect(prefillFromParams(get("product=hoodie&method=screen_print&qty=60&colours=2&style=Gildan%20hoodie"))).toEqual({ productType: "hoodie", method: "screen_print", quantity: 60, colorCount: 2, productStyle: "Gildan hoodie" });
    expect(prefillFromParams(get("product=boat&method=laser&qty=-4&colours=99&style=%3Cb%3E"))).toEqual({ productStyle: "b" }); expect(prefillFromParams(get(""))).toBeNull();
  });
  test("nearby places never repeat a name or the place itself", () => {
    const idx = placeIndex();
    for (const p of idx.core.slice(0, 200)) { const names = idx.nearby(p).map((n) => n.name); expect(new Set(names).size, p.slug).toBe(names.length); expect(names).not.toContain(p.name); }
  });
  test("every placement has a drawing on the right side of the garment, and no method is left without a place", () => {
    expect(viewOf("back")).toBe("back"); expect(viewOf("hat-side")).toBe("side"); expect(viewOf("left-chest")).toBe("front");
    for (const m of ["screen-printing", "embroidery", "dtf", "dtg", "vinyl", "heat-press", "sublimation", "patches"]) expect(LOCATIONS.some((l) => l.suits.includes(m)), m).toBe(true);
    const art = read("src/features/seo/Art.tsx"); for (const l of LOCATIONS) expect(art.includes(`"${l.slug}"`) || new RegExp(`\\b${l.slug}: \\{`).test(art), l.slug).toBe(true);
  });
});

describe("moved addresses", () => {
  test("a comparison asked for backwards goes straight to its one address", () => {
    expect(retiredPath("compare", ["dtg-vs-screen-printing"])).toBe("/compare/screen-printing-vs-dtg");
    expect(retiredPath("compare", ["screen-printing-vs-dtg"])).toBeNull(); expect(retiredPath("compare", ["boats-vs-dtg"])).toBeNull();
  });
});
