import { describe, expect, test } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { OFFER_GROUPS } from "@/features/seo/OfferBand";
import { ZILLIONS_ONLY } from "@/lib/hosts";
import { METHODS } from "@/lib/seo/methods";
import { SHOP_METHODS, ANGLES, shopPage } from "@/lib/seo/shops";
import { PRODUCT_TYPES } from "@/lib/site-seo";

// REQ-012, REQ-043, REQ-070: every page a search can land on ends with everything Zillions sells, linked.
const src = join(process.cwd(), "src");
const read = (f: string) => readFileSync(join(src, f), "utf8");
const pages = (dir: string): string[] => readdirSync(join(src, dir)).flatMap((f) => (statSync(join(src, dir, f)).isDirectory() ? pages(`${dir}/${f}`) : f === "page.tsx" ? [`${dir}/${f}`] : []));
const FAMILIES = ["answers", "blog", "brands", "bundles", "compare", "cost", "custom", "decoration", "for", "guides", "in", "placement", "product", "services", "shipping", "tools", "about", "faq", "how-it-works", "reviews", "rush-orders"];
const FRAMES: Record<string, string> = { FamilyPage: "features/seo/FamilyPage.tsx", HubPage: "features/seo/HubPage.tsx", ToolPage: "features/tools/ToolPage.tsx", ServicePage: "features/services/ServicePage.tsx" };

const hasBand = (file: string): boolean => {
  const s = read(file);
  if (s.includes("<OfferBand")) return true;
  if (/<ContentPage offers /.test(s)) return read("features/site/ContentPage.tsx").includes("<OfferBand");
  return Object.entries(FRAMES).some(([name, f]) => s.includes(`<${name} `) && read(f).includes("<OfferBand"));
};

describe("the offer list", () => {
  test.each(FAMILIES.flatMap((f) => pages(`app/${f}`)))("%s ends with it", (file) => { expect(hasBand(file), file).toBe(true); });
  test("it names every product and every method", () => {
    const links = OFFER_GROUPS.flatMap((g) => g.links.map((l) => l.href));
    for (const p of PRODUCT_TYPES) expect(links).toContain(`/custom/${p.slug}`);
    for (const m of METHODS) expect(links.some((h) => h === `/services/${m.slug}` || h === `/decoration/${m.slug}`), m.slug).toBe(true);
    for (const h of ["/quote?product=promo", "/bundles", "/rush-orders", "/quote"]) expect(links).toContain(h);
  });
  test("a print shop store never shows it", () => {
    for (const p of ["/answers", "/answers/x", "/rush-orders", "/faq", "/blog/x", "/tools", "/services/dtf"]) expect(ZILLIONS_ONLY.test(p), p).toBe(true);
    expect(read("app/product/[id]/page.tsx")).toMatch(/tenant\.is_platform && <div[^\n]*<OfferBand/);
  });
  test("a print shop store's missing page offers no page the store answers 404 for", () => {
    expect(read("app/not-found.tsx")).toContain('{own && <Link className="underline hover:text-brand-red" href="/cost">');
  });
  test("a print shop page links to every method and every angle of its own side", () => {
    const hrefs = shopPage({ method: SHOP_METHODS[0], angle: ANGLES[0].slug, place: null }, null)!.links.map((l) => l.href);
    for (const m of SHOP_METHODS.slice(1)) expect(hrefs).toContain(`/shops/${m}/${ANGLES[0].slug}`);
    for (const a of ANGLES.slice(1)) expect(hrefs).toContain(`/shops/${SHOP_METHODS[0]}/${a.slug}`);
    for (const h of hrefs) expect(h).toMatch(/^\/shops\//);
  });
});
