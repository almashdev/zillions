import { describe, test, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as matrices from "@/lib/pricing/matrices";
import { applyPricing } from "@/lib/pricing/matrices";
import { priceLine, addBusinessDays, dtgShirtType } from "@/lib/pricing/line";
import { calculateLineItemPrice } from "@/lib/pricing/engine";
import { tenantForHost } from "@/server/tenant";
import { readRoles } from "@/server/careers";
import { sniffDesign, isOwnKey } from "@/server/storage";
import { readCartLine, CartProblem } from "@/server/checkout";

const product = { product_type: "t-shirt" as const, variants: [{ color: "Black", color_hex: "#000000", sizes: ["M"], images: [] }, { color: "White", color_hex: "#ffffff", sizes: ["M"], images: [] }] };

describe("pricing settings", () => {
  test("the seeded setting equals the engine's defaults (prices customers see today do not change)", () => {
    const sql = readFileSync(new URL("../../db/migrations/0006_settings.sql", import.meta.url), "utf8");
    const seed = JSON.parse(/\('pricing', \$json\$(.*?)\$json\$/s.exec(sql)![1]!) as Record<string, unknown>;
    delete seed.QTY_TIER_BOUNDARIES; // taken out by 0101
    for (const [k, v] of Object.entries(seed)) expect((matrices as Record<string, unknown>)[k], k).toEqual(v);
  });
  test("a changed setting changes the price, and the default restores it", () => {
    const before = calculateLineItemPrice("t-shirt", { method: "screen_print", colorCount: 1, locations: ["front"], printSize: "medium", quantity: 24 }, "standard").lineTotal;
    const base = matrices.GARMENT_BASE_PRICES;
    applyPricing({ GARMENT_BASE_PRICES: { ...base, "t-shirt": base["t-shirt"]! + 1 } });
    expect(calculateLineItemPrice("t-shirt", { method: "screen_print", colorCount: 1, locations: ["front"], printSize: "medium", quantity: 24 }, "standard").lineTotal).toBeCloseTo(before + 24, 2);
    applyPricing({ GARMENT_BASE_PRICES: base });
  });
});

describe("a cart line priced on the server", () => {
  const line = { color: "Black", sizes: { M: 12, L: 12 }, printMethod: "screen_print" as const, locations: ["front" as const], printSize: "medium" as const, colorCount: 2, speedTier: "standard" as const };
  test("line total is unit times quantity plus setup, in whole cents", () => {
    const p = priceLine(product, line);
    expect(p.quantity).toBe(24);
    expect(p.lineTotalCents).toBe(p.unitCents * p.quantity + p.setupCents);
    expect(p.unitCents).toBe(p.garmentUnitCents + p.decorationUnitCents);
    expect(Number.isInteger(p.lineTotalCents)).toBe(true);
  });
  test("the rush minimum is carried in setup, so the sum still holds", () => {
    const p = priceLine(product, { ...line, sizes: { M: 2 }, speedTier: "rush", printMethod: "dtf", colorCount: undefined });
    expect(p.lineTotalCents).toBe(p.unitCents * 2 + p.setupCents);
    expect(p.setupCents).toBeGreaterThan(0);
  });
  test("it equals what the editor shows", () => {
    const shown = calculateLineItemPrice("t-shirt", { method: "screen_print", colorCount: 2, locations: ["front"], printSize: "medium", quantity: 24 }, "standard").lineTotal;
    expect(priceLine(product, line).lineTotalCents).toBe(Math.round(shown * 100));
  });
  test("DTG reads light or coloured from the variant", () => { expect(dtgShirtType("#ffffff")).toBe("light"); expect(dtgShirtType("#000000")).toBe("colored"); });
  test("an order of Thursday evening counts from Thursday in Toronto", () => { expect(addBusinessDays(new Date("2026-11-13T02:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2026-11-13"); });
  test("business days skip weekends", () => { expect(addBusinessDays(new Date("2026-11-13T12:00:00Z"), 1).toISOString().slice(0, 10)).toBe("2026-11-16"); });
  test("nothing about money is read from the browser", () => {
    const l = readCartLine({ productId: "00000000-0000-0000-0000-000000000001", printMethod: "dtf", locations: ["front", "front", "moon"], sizeBreakdown: { M: 5, L: -2, "<x>": 3 }, specs: { print_size: "huge" }, lineTotal: 0.01, unitPrice: 0.01,
      designFileUrl: "/files/designs/2026/11/00000000-0000-0000-0000-000000000002.png", canvasRenderUrl: "https://evil.example.test/x.png" });
    expect(l).not.toHaveProperty("lineTotal");
    expect(l.sizes).toEqual({ M: 5 });
    expect(l.locations).toEqual(["front"]);
    expect(l.printSize).toBe("medium");
    expect(l.designKey).toBe("designs/2026/11/00000000-0000-0000-0000-000000000002.png");
    expect(l.renderKey).toBeNull();
  });
  test("a line without a method, a location or a quantity is refused in plain words", () => {
    // a cap comes in S/M and L/XL, and a bag in One Size
    expect(readCartLine({ productId: "00000000-0000-0000-0000-000000000001", printMethod: "dtf", locations: ["front"], sizeBreakdown: { "S/M": 2, "L/XL": 24, "One Size": 1 } }).sizes).toEqual({ "S/M": 2, "L/XL": 24, "One Size": 1 });
    expect(() => readCartLine({ productId: "00000000-0000-0000-0000-000000000001", printMethod: "laser", locations: ["front"], sizeBreakdown: { M: 1 } })).toThrow(CartProblem);
    expect(() => readCartLine({ productId: "00000000-0000-0000-0000-000000000001", printMethod: "dtf", locations: [], sizeBreakdown: { M: 1 } })).toThrow(/location/);
    expect(() => readCartLine({ productId: "x", printMethod: "dtf", locations: ["front"], sizeBreakdown: { M: 1 } })).toThrow(/no longer/);
  });
  test("a side that carries artwork is priced, whatever the browser listed, and only our own files are kept", () => {
    const base = { productId: "00000000-0000-0000-0000-000000000001", printMethod: "dtf", sizeBreakdown: { M: 5 } }, F = (kind: string) => `/files/${kind}s/2026/12/00000000-0000-0000-0000-000000000002.png`;
    const sides = [{ location: "front", files: [F("design")], render: F("render") }, { location: "back", files: ["https://example.test/x.png", "/files/../secret"], render: F("render") }, { location: "moon", files: [F("design")] }, { location: "hood", files: [], render: null }];
    const l = readCartLine({ ...base, locations: ["front"], sides });
    expect(l.locations).toEqual(["front", "back"]);
    expect(l.sides).toEqual([{ location: "front", files: [F("design").slice(7)], render: F("render").slice(7) }, { location: "back", files: [], render: F("render").slice(7) }]);
    expect(l.designKey).toBe(F("design").slice(7)); expect(l.renderKey).toBe(F("render").slice(7));
    expect(readCartLine({ ...base, locations: ["front"], sides: "nonsense" }).sides).toEqual([]);
  });
});

describe("storefront by host", () => {
  const row = (o: Record<string, unknown>) => ({ id: "1", slug: "zillions", custom_domain: null, name: "Zillions", plan: "paid" as const, logo_url: null, brand_colors: { primary: "#cc0000", secondary: "#0a0a0a" }, contact_email: "a@example.test", contact_phone: null, is_zillions: false, is_active: true, ...o });
  const map = [row({ is_zillions: true }), row({ id: "2", slug: "acme", name: "Acme" }), row({ id: "3", slug: "paid", custom_domain: "shop.example.test" }), row({ id: "4", slug: "gone", is_active: false })];
  test("the root domain and www are Zillions", () => { expect(tenantForHost("zillions.ink", map)?.id).toBe("1"); expect(tenantForHost("www.zillions.ink:443", map)?.id).toBe("1"); });
  test("a subdomain is its storefront", () => { expect(tenantForHost("acme.zillions.ink", map)?.id).toBe("2"); });
  test("a custom domain is its storefront", () => { expect(tenantForHost("shop.example.test", map)?.id).toBe("3"); });
  test("an unknown or inactive storefront is nobody", () => { expect(tenantForHost("nope.zillions.ink", map)).toBeNull(); expect(tenantForHost("gone.zillions.ink", map)).toBeNull(); expect(tenantForHost("other.example.test", map)).toBeNull(); });
});

describe("careers feed", () => {
  test("only Zillions roles, pay never read, apply opens the central application", () => {
    const roles = readRoles({ roles: [{ id: "printer-1", title: "Press Operator", business: "zillions", location: "Toronto", salary: "secret", pay: 1 }, { id: "x", title: "Other", business: "another" }, { id: "bad id", title: "Bad" }, { id: "closed", title: "Closed", open: false }] }, "https://almash.example.test/careers/apply");
    expect(roles).toHaveLength(1);
    expect(JSON.stringify(roles)).not.toMatch(/secret|salary|pay/);
    expect(roles[0]!.applyUrl).toBe("https://almash.example.test/careers/apply?role=printer-1&business=zillions");
  });
  test("the role's own apply address on the central site is used; any other host is not", () => {
    const roles = readRoles({ roles: [{ id: "a", title: "Role A", business: "zillions", apply_url: "https://almash.ca/careers/apply/a" }, { id: "b", title: "Role B", business: "zillions", apply_url: "https://evil.example.test/apply" }] }, "https://almash.ca/careers/apply");
    expect(roles[0]!.applyUrl).toBe("https://almash.ca/careers/apply/a");
    expect(roles[1]!.applyUrl).toBe("https://almash.ca/careers/apply?role=b&business=zillions");
  });
  test("the app's list of every Almash role keeps the other businesses and names each one", () => {
    const raw = { roles: [{ id: "a", title: "Role A", business: "zillions" }, { id: "b", title: "Role B", business: "another" }, { id: "c", title: "Role C", business: "another", open: false }] };
    expect(readRoles(raw, "https://almash.ca/careers/apply", true).map((r) => [r.id, r.business])).toEqual([["a", "zillions"], ["b", "another"]]);
    expect(readRoles(raw, "https://almash.ca/careers/apply").map((r) => r.id)).toEqual(["a"]);
  });
  test("a feed of the wrong shape gives no roles", () => { expect(readRoles("<html>", "x")).toEqual([]); expect(readRoles(null, "x")).toEqual([]); });
});

describe("uploads", () => {
  const b = (s: string) => new Uint8Array(Buffer.from(s, "latin1"));
  test("the type is read from the bytes", () => {
    expect(sniffDesign(b("\x89PNG\r\n\x1a\n...."))?.ext).toBe("png");
    expect(sniffDesign(b("%PDF-1.7"))?.ext).toBe("pdf");
    expect(sniffDesign(b("8BPS...."))?.ext).toBe("psd");
    expect(sniffDesign(b("%!PS-Adobe-3.0 EPSF-3.0"))?.ext).toBe("eps");
    expect(sniffDesign(b('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg">'))?.ext).toBe("svg");
    expect(sniffDesign(b("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffDesign(b("MZ\x90\x00"))).toBeNull();
  });
  test("only keys the server made are accepted", () => {
    expect(isOwnKey("designs/2026/11/00000000-0000-0000-0000-000000000002.png")).toBe(true);
    expect(isOwnKey("designs/../../etc/passwd")).toBe(false);
    expect(isOwnKey("https://evil.example.test/x.png")).toBe(false);
  });
});
