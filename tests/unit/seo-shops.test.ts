import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { checkMeta } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";
import { ANGLES, SHOP_METHODS, addressable, basePaths, coreCount, coreFiles, coreUrl, indexable, localPlaces, parse, pathOf, shopPage } from "@/lib/seo/shops";
import { customerBoard, kitRef, priceBreaks, turnaround, planCard } from "@/lib/seo/data-blocks";
import { priceAt } from "@/lib/seo-pages";
import { methodBySlug } from "@/lib/seo/methods";
import { placeBySlug, placeIndex } from "@/lib/seo/places";
import { resolveFull } from "@/lib/seo/localized";
import { USE_CASES } from "@/lib/seo/usecases";
import { QTY_BANDS } from "@/lib/site-seo";

const DASH = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
const toronto = placeBySlug("toronto-on-ca")!;

describe("print shop pages (REQ-082)", () => {
  test("addresses parse into method, angle and place; bad ones are refused", () => {
    expect(parse(["dtf", "payouts", "in", "toronto-on-ca"])).toEqual({ method: "dtf", angle: "payouts", place: "toronto-on-ca" });
    expect(pathOf(parse(["embroidery", "equipment"])!)).toBe("/shops/embroidery/equipment");
    for (const bad of [[], ["dtf"], ["patches", "payouts"], ["dtf", "mystery"], ["dtf", "payouts", "in"], ["dtf", "payouts", "x"]]) expect(parse(bad), bad.join("/")).toBeNull();
  });
  test("every method and angle builds a page with a unique title and description, valid meta, one data board", () => {
    const seen = new Set<string>();
    for (const m of SHOP_METHODS) for (const a of ANGLES) {
      const p = shopPage({ method: m, angle: a.slug, place: null }, null)!;
      expect(p, `${m}/${a.slug}`).toBeTruthy(); expect(p.sections.length).toBeGreaterThan(1);
      expect(checkMeta({ title: p.title, description: p.description, path: p.path, origin: SITE.origin } as never)).toBeDefined();
      expect(p.title.length).toBeGreaterThanOrEqual(20); expect(p.title.length).toBeLessThanOrEqual(60);
      expect(DASH.test(JSON.stringify(p)), p.path).toBe(false);
      for (const k of [p.title, p.description]) { expect(seen.has(k), `duplicate: ${k}`).toBe(false); seen.add(k); }
    }
  });
  test("a place page says what is real: shops are taken in Canada and the United States, other countries are coming soon and not indexed", () => {
    const fr = placeIndex().all.find((p) => p.cc === "FR" && p.kind === "region")!;
    const ca = shopPage({ method: "dtf", angle: "join-the-network", place: toronto.slug }, toronto)!; const out = shopPage({ method: "dtf", angle: "join-the-network", place: fr.slug }, fr)!;
    expect(ca.h1).toContain("Toronto"); expect(out.lead).toContain("coming soon");
    expect(indexable({ method: "dtf", angle: "join-the-network", place: toronto.slug }, toronto, true)).toBe(true);
    expect(indexable({ method: "dtf", angle: "join-the-network", place: toronto.slug }, toronto, false)).toBe(false);
    expect(indexable({ method: "dtf", angle: "join-the-network", place: fr.slug }, fr, true)).toBe(false);
    expect(indexable({ method: "dtf", angle: "join-the-network", place: null }, null, false)).toBe(true);
  });
  test("sitemap files list the base pages, and place pages only for places with a dataset; the count is arithmetic", () => {
    expect(basePaths().length).toBe(36);
    const pl = localPlaces((s) => s === toronto.slug); expect(pl.map((p) => p.slug)).toEqual([toronto.slug]);
    expect(coreCount(pl)).toBe(36); expect(coreFiles(pl)).toBe(1); expect(new Set(Array.from({ length: 36 }, (_, i) => coreUrl(pl, i))).size).toBe(36);
    expect(coreCount(localPlaces(() => false))).toBe(0);
    expect(addressable()).toBe(36 * (1 + placeIndex().served.size)); expect(addressable()).toBeGreaterThan(20_000);
  });
  test("a shop page links only to shop pages, the signup and legal pages, and names no customer-side page", () => {
    for (const m of SHOP_METHODS) for (const a of ANGLES) {
      const p = shopPage({ method: m, angle: a.slug, place: toronto }.place ? { method: m, angle: a.slug, place: toronto.slug } : { method: m, angle: a.slug, place: null }, toronto)!;
      for (const l of [...p.links, ...p.trail.flatMap(([, h]) => (h ? [{ href: h }] : []))]) expect(l.href === "/" || l.href.startsWith("/shops"), l.href).toBe(true);
    }
  });
  test("no customer-side file links to the shop tree", () => {
    const root = join(process.cwd(), "src"); const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : []; });
    const ours = ["lib/seo/shops.ts", "features/shops/ShopsPage.tsx", "app/shops/page.tsx", "app/shops/[...slug]/page.tsx", "app/sitemap-shops.xml/route.ts", "app/shops-sitemaps/[file]/route.ts", "server/shops.ts", "app/robots.txt/route.ts"].map((f) => join(root, f));
    for (const f of walk(root)) { if (ours.includes(f)) continue; expect(/["'`]\/shops(["'`/?#]|-sitemaps)/.test(readFileSync(f, "utf8")), `${f} links to the shop tree`).toBe(false); }
  });
});

describe("customer data cards (REQ-082, section I)", () => {
  test("price breaks use the engine's own numbers and are hidden without a table", () => {
    const rows = QTY_BANDS.map((q) => priceAt("t-shirt", "screen_print", q));
    const s = priceBreaks(rows)!; expect(s.chart!.bars.length).toBe(QTY_BANDS.length); expect(s.chart!.bars[0]!.value).toBe(Math.round(rows[0]!.perPieceAllIn * 100));
    expect(priceBreaks(undefined)).toBeNull(); expect(priceBreaks([rows[0]!])).toBeNull();
  });
  test("turnaround, use case and place cards carry real text; place cards show once the kit holds a dataset (kit 0.14 does)", () => {
    expect(turnaround(toronto)!.timeline!.length).toBe(3); expect(planCard(USE_CASES[0])!.table!.rows.length).toBe(USE_CASES[0]!.tips.length); expect(planCard(undefined)).toBeNull();
    const b = customerBoard({ method: methodBySlug("embroidery"), use: USE_CASES[0], place: toronto });
    expect(resolveFull("/decoration/embroidery/for/corporate-merch/in/toronto-on-ca")!.page.boardIn?.place?.slug).toBe("toronto-on-ca");
    expect(b.sections.map((s) => s.id)).toEqual(["method-facts", "fabric-fit", "use-case", "turnaround", "people", "age", "income", "languages", "climate", "bylaws", "nearby"]);
    const on = customerBoard({ place: placeBySlug("ontario-ca")! }).sections.map((s) => s.id); expect(on).toContain("observances"); expect(customerBoard({ method: methodBySlug("embroidery") }).sections.map((s) => s.id)).not.toContain("turnaround");
    expect(DASH.test(JSON.stringify(b))).toBe(false); expect(kitRef(toronto).slug).toBe("canada-ontario-toronto");
  });
});
