import { expect, test } from "vitest";
import { bundleList } from "@/lib/bundles";
import { invoiceBody, type Invoice } from "@/lib/invoice";
import { priceLine } from "@/lib/pricing/line";
import { bigPieces, isBigSize } from "@/lib/sizes";
import { priceAnswer, priceStart } from "@/lib/tool-answers";

const product = { product_type: "t-shirt" as const, variants: [{ color: "Black", color_hex: "#000000", sizes: ["M", "2XL"], images: [] }] };
const line = { color: "Black", sizes: { M: 24 } as Record<string, number>, printMethod: "screen_print" as const, locations: ["front" as const], printSize: "medium" as const, colorCount: 1, speedTier: "standard" as const };

test("2XL and larger, however a supplier writes it, and nothing smaller", () => {
  for (const s of ["2XL", "XXL", "3XL", "XXXL", "5XL", "2XLT", "10XL", "2xl", "2X", "2XL/3XL"]) expect(isBigSize(s), s).toBe(true);
  for (const s of ["XS", "2XS", "XXS", "S", "M", "L", "XL", "XLT", "S/M", "L/XL", "One Size", "2T", "OSFA"]) expect(isBigSize(s), s).toBe(false);
  expect(bigPieces({ M: 10, "2XL": 3, "3XL": 2, XXL: -1 })).toBe(5);
});
test("each large piece adds three dollars to the line, and the sums of an order still hold", () => {
  const plain = priceLine(product, line), big = priceLine(product, { ...line, sizes: { M: 18, "2XL": 4, "3XL": 2 } });
  expect(plain.sizeExtraCents).toBe(0);
  expect(big.sizeExtraCents).toBe(1800);
  expect(big.lineTotalCents).toBe(plain.lineTotalCents + 1800);
  expect(big.unitCents).toBe(plain.unitCents);
  expect(big.lineTotalCents).toBe(big.unitCents * big.quantity + big.setupCents);
});
test("a store's markup raises the extra too", () => { expect(priceLine(product, { ...line, sizes: { "2XL": 10 } }, 25).sizeExtraCents).toBe(3750); });
test("a bundle is a good deal: a quarter or more under the calculator's price for the same items", () => { for (const b of bundleList()) expect(b.price, b.name).toBeLessThan(b.apart * 0.75); });
test("the calculator says it for clothing and not for hats", () => {
  expect(priceAnswer(priceStart({ type: "hoodie" }), "screen_print").delivery).toContain("2XL and larger add $3.00 a piece.");
  expect(priceAnswer(priceStart({ type: "hat-snapback", method: "embroidery" }), "embroidery").delivery).not.toContain("2XL");
});
test("the invoice names the extra apart from the setup", () => {
  const i = { number: "Z-1", token: "t", status: "paid", date: "2026-12-25", customer_name: "Sam Sample", email: null, address: null, seller: "Zillions", store: false, seller_address: null, tax_number: null, contact: null, origin: "",
    items: [{ name: "Tee", color: null, quantity: 24, method: null, unit_cents: 1000, setup_cents: 11800, size_extra_cents: 1800, total_cents: 35800 }, { name: "Cap", color: null, quantity: 1, method: null, unit_cents: 1000, setup_cents: 300, size_extra_cents: 300, total_cents: 1300 }],
    subtotal_cents: 37100, setup_cents: 12100, discount_cents: 0, shipping_cents: 0, tax_cents: 0, tax_label: null, total_cents: 37100, paid_cents: 37100, refunded_cents: 0, balance_cents: 0, etransfer_email: null, note: null } as Invoice;
  const body = invoiceBody(i);
  expect(body).toContain("each plus $100.00 setup plus $18.00 for 2XL and larger: $358.00");
  expect(body).toContain("$10.00 each plus $3.00 for 2XL and larger: $13.00");
});
