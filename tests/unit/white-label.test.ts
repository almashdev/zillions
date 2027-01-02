import { describe, expect, test, vi } from "vitest";
import { layout, storeBrand, type Sender } from "../../emails/theme";
import { TEMPLATES, TEMPLATE_CODES } from "../../emails/templates";
import { priceLine, withMarkup } from "@/lib/pricing/line";
import { calculateLineItemPrice } from "@/lib/pricing/engine";
import { isRootHost, ZILLIONS_ONLY } from "@/lib/hosts";
import { accentVars } from "@/lib/store-theme";
import { domainVerified } from "@/server/stores";

const sender: Sender = { origin: "https://zillions.example.test", fromName: "Zillions", fromAddress: "orders@zillions.example.test", replyTo: "hello@zillions.example.test", footerAddress: "Zillions, Toronto", supportEmail: "hello@zillions.example.test" };
const store = storeBrand({ name: "Lake Print Co", primary: "#0055aa", secondary: "#112233", logo_url: null, support_email: "hi@lakeprint.example.test", origin: "https://shop.lakeprint.example.test" })!;
const vars = { first_name: "Sam", order_number: "Z-10001", order_token: "a".repeat(48), total: "$480.25", subtotal: "$400.00", shipping: "$25.00", tax: "$55.25", items: [{ name: "Tee", detail: "24 x Black", total: "$400.00" }],
  link: "https://shop.lakeprint.example.test/account/verify?t=x", tracking: "1Z", refunded: "$1.00", quote_number: "Q-1", quote_token: "b".repeat(48), sign_token: "c".repeat(48), total_before_tax: "$400.00" };

describe("store-branded customer email", () => {
  const customer = TEMPLATE_CODES.filter((c) => /^(customer|account)_/.test(c) && TEMPLATES[c]!.category !== "staff");
  test.each(customer)("%s in a store's brand never names Zillions", (code) => {
    const t = TEMPLATES[code]!;
    const r = layout(t.build(vars, { origin: store.origin }), sender, t.category === "marketing" ? `${store.origin}/unsubscribe?t=x` : null, store);
    expect(r.subject + r.html + r.text).not.toMatch(/zillions/i);
    expect(r.html).toContain("Lake Print Co");
    expect(r.html).toContain("#0055aa");
  });
  test("a brand with a bad origin or colour is not used as given", () => {
    expect(storeBrand({ name: "X", origin: "javascript:alert(1)" })).toBeNull();
    expect(storeBrand({ name: "X", origin: "https://x.example.test", primary: "red" })!.primary).toBe("#111111");
  });
});

describe("store prices: the Zillions price is the floor", () => {
  const product = { product_type: "t-shirt" as const, variants: [{ color: "Black", color_hex: "#000000", sizes: ["M"], images: [] }] };
  const line = { color: "Black", sizes: { M: 24 }, printMethod: "screen_print" as const, locations: ["front" as const], printSize: "medium" as const, colorCount: 2, speedTier: "standard" as const };
  test("a markup raises every part and the line keeps unit x qty + setup", () => {
    const base = priceLine(product, line), up = priceLine(product, line, 25);
    expect(up.lineTotalCents).toBeGreaterThan(base.lineTotalCents);
    expect(up.lineTotalCents).toBe(up.unitCents * up.quantity + up.setupCents);
    expect(Math.abs(up.lineTotalCents - Math.round(base.lineTotalCents * 1.25))).toBeLessThanOrEqual(24);
  });
  test("no markup or a negative one is the Zillions price exactly", () => {
    expect(priceLine(product, line, 0)).toEqual(priceLine(product, line));
    expect(priceLine(product, line, -10)).toEqual(priceLine(product, line));
  });
  test("the editor's figure equals the server's", () => {
    const b = withMarkup(calculateLineItemPrice("t-shirt", { method: "screen_print", colorCount: 2, locations: ["front"], printSize: "medium", quantity: 24 }, "standard"), 30, 24);
    expect(Math.round(b.lineTotal * 100)).toBe(priceLine(product, line, 30).lineTotalCents);
  });
});

describe("store hosts", () => {
  test("the root and local addresses are Zillions; every other host is a store", () => {
    expect(isRootHost("zillions.ink", "zillions.ink")).toBe(true);
    expect(isRootHost("www.zillions.ink:443", "zillions.ink")).toBe(true);
    expect(isRootHost("127.0.0.1:3102", "zillions.ink")).toBe(true);
    expect(isRootHost("lakeprint.zillions.ink", "zillions.ink")).toBe(false);
    expect(isRootHost("shop.lakeprint.example.test", "zillions.ink")).toBe(false);
  });
  test("Zillions pages and portals are closed on a store, the store's pages are open", () => {
    for (const p of ["/about", "/blog/x", "/for-print-shops", "/staff", "/admin/settings", "/shop", "/po/abc", "/services/dtg", "/sitemap.xml", "/sitemaps/own.xml", "/sitemap-shops.xml", "/shops-sitemaps/1.xml", "/og", "/tools/size-guide", "/how-it-works", "/reviews", "/in/ottawa", "/for/teams", "/compare", "/brands", "/placement", "/decoration"]) expect(ZILLIONS_ONLY.test(p), p).toBe(true);
    for (const p of ["/", "/catalog", "/product/tee", "/cart", "/checkout", "/order/x", "/account/login", "/terms", "/privacy", "/contact", "/quote", "/q/x", "/sign/x", "/files/designs/x", "/shopping", "/robots.txt", "/review/x", "/investors", "/garment/hoodie.front.2d5a27.svg", "/media/tee/x"]) expect(ZILLIONS_ONLY.test(p), p).toBe(false);
  });
  test("a store accent becomes the palette variables", () => {
    expect(accentVars("#0055aa")).toEqual({ "--brand-accent": "0 85 170", "--brand-accent-dark": "0 68 136", "--brand-accent-on-dark": "89 145 200" });
    expect(accentVars("blue")).toBeNull();
  });
});

describe("own domain check", () => {
  const c = { id: "x", domain: "shop.lakeprint.example.test", token: "f".repeat(32) };
  test("a CNAME to the target verifies", async () => {
    expect(await domainVerified(c, "stores.zillions.ink", { cname: async () => ["stores.zillions.ink."], txt: async () => [] })).toBe(true);
  });
  test("the TXT token verifies when there is no CNAME", async () => {
    expect(await domainVerified(c, "stores.zillions.ink", { cname: async () => { throw new Error("ENODATA"); }, txt: async () => [["f".repeat(16), "f".repeat(16)]] })).toBe(true);
  });
  test("anything else does not", async () => {
    expect(await domainVerified(c, "stores.zillions.ink", { cname: async () => ["elsewhere.example.test"], txt: async () => [["nope"]] })).toBe(false);
  });
});

describe("the question of the server's own-domain router", () => {
  test("a store is ours, a stranger is not, and an unread list is 'try again', never 'not ours'", async () => {
    const db = await import("@/server/db");
    const { GET } = await import("../../src/app/internal/tls-allowed/route");
    const ask = async (d: string, h: Record<string, string> = {}) => (await GET(new Request(`http://zillions-web:3000/internal/tls-allowed?domain=${d}`, { headers: h }))).status;
    const spy = vi.spyOn(db, "cached").mockRejectedValue(new Error("no database"));
    expect(await ask("shop.example.test")).toBe(503);
    spy.mockResolvedValue([{ id: "1", slug: "acme", custom_domain: "shop.example.test", name: "Acme", is_active: true, is_zillions: false }]);
    expect(await ask("shop.example.test")).toBe(200);
    expect(await ask("other.example.test")).toBe(404);
    expect(await ask("shop.example.test", { "cf-connecting-ip": "203.0.113.9" })).toBe(404);
    spy.mockRestore();
  });
});
