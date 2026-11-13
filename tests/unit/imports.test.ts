import { describe, test, expect } from "vitest";
import { readFileSync } from "node:fs";
// @ts-expect-error the import scripts are plain Node modules without types
import { mapProduct, mapCustomer, typeOf } from "../../scripts/import-shopify.mjs";
// @ts-expect-error the import scripts are plain Node modules without types
import { mapPost, toMarkdown } from "../../scripts/import-blog.mjs";
// @ts-expect-error the import scripts are plain Node modules without types
import { args, slugify, stripHtml } from "../../scripts/import-lib.mjs";

const shop = JSON.parse(readFileSync(new URL("../fixtures/shopify-export.json", import.meta.url), "utf8"));
const feed = JSON.parse(readFileSync(new URL("../fixtures/blog-feed.json", import.meta.url), "utf8"));

describe("Shopify import mapping", () => {
  test("a product keeps its address, colours, sizes, pictures and lowest price", () => {
    const { product } = mapProduct(shop.products[0]);
    expect(product).toMatchObject({ slug: "classic-heavy-tee", name: "Classic Heavy Tee", product_type: "t-shirt", brand: "Example Mills", base_price: "8.75", is_active: true, description: "A heavy cotton tee for screen printing ." });
    expect(product.variants).toEqual([{ color: "Black", color_hex: "", sizes: ["M", "L"], images: ["https://cdn.example.test/tee-black.jpg"] }, { color: "White", color_hex: "", sizes: ["M"], images: [] }]);
  });
  test("a draft stays hidden, and a product with no matching type is left out with the reason", () => {
    expect(mapProduct(shop.products[1]).product).toMatchObject({ product_type: "hoodie", is_active: false });
    expect(mapProduct(shop.products[2]).skip).toMatch(/no matching product type/);
    expect(typeOf({ title: "Dad Hat" })).toBe("hat-dad"); expect(typeOf({ title: "Snapback Cap" })).toBe("hat-snapback"); expect(typeOf({ title: "Sofa" })).toBeNull();
  });
  test("a customer needs an email; consent is carried only when the store recorded it", () => {
    expect(mapCustomer(shop.customers[0]).customer).toEqual({ email: "jo.sample@example.test", name: "Jo Sample", phone: "+1 416 555 0101", marketing: true });
    expect(mapCustomer(shop.customers[1]).customer.marketing).toBe(false);
    expect(mapCustomer(shop.customers[2]).skip).toBe("no email address");
  });
});

describe("blog import mapping", () => {
  test("a post becomes Markdown with a description that fits", () => {
    const { post } = mapPost(feed.blogs[0]);
    expect(post).toMatchObject({ slug: "screen-printing-vs-dtf", cover_url: "https://cdn.example.test/cover.jpg", published_at: "2026-03-02T15:00:00.000Z" });
    expect(post.body_md).toContain("## Start with the quantity"); expect(post.body_md).toContain("- Under 24 pieces: DTF"); expect(post.body_md).toContain("[services page](/services)"); expect(post.body_md).toContain("**larger runs**");
    expect(post.description.length).toBeGreaterThanOrEqual(20); expect(post.description.length).toBeLessThanOrEqual(200);
  });
  test("a post with no date is kept as a draft, with an address and a description made from its text", () => {
    const { post } = mapPost(feed.blogs[1]);
    expect(post.published_at).toBeNull(); expect(post.slug).toBe("a-draft-about-embroidery-thread-and-stitch-counts"); expect(post.description.length).toBeGreaterThanOrEqual(20);
  });
  test("a post that breaks the rules is left out with the reason; scripts never survive", () => {
    expect(mapPost(feed.blogs[2]).skip).toMatch(/title/);
    expect(toMarkdown('<p>Hello</p><script>alert(1)</script>')).toBe("Hello");
  });
});

describe("import helpers", () => {
  test("nothing is written unless --apply is given", () => {
    expect(args(["--file", "a.json"])).toMatchObject({ apply: false, live: false, file: "a.json" });
    expect(args(["--file", "a.json", "--apply"]).apply).toBe(true);
    expect(args(["--apply", "--dry-run"]).apply).toBe(false);
  });
  test("addresses and plain text", () => { expect(slugify("Crème Brûlée Tee!")).toBe("creme-brulee-tee"); expect(stripHtml("<p>A &amp; B</p>")).toBe("A & B"); });
});
