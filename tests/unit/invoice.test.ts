import { describe, expect, test } from "vitest";
import { invoiceBody, invoicePdf, type Invoice } from "@/lib/invoice";

const base: Invoice = {
  number: "Z-10001", token: "a".repeat(48), status: "paid", date: "2026-11-15T15:00:00Z", customer_name: "Sam Sample", email: "sam@example.test",
  address: { line1: "1 Bill St", city: "Ottawa", province: "ON", postal_code: "K1A 0B1" }, seller: "Zillions", store: false, seller_address: "Toronto, Ontario, Canada",
  tax_number: null, contact: "hello@zillions.example.test", origin: "https://zillions.example.test",
  items: [{ name: "Tee", color: "Black", quantity: 24, method: "screen_print", unit_cents: 1500, setup_cents: 2500, total_cents: 38500 }],
  subtotal_cents: 36000, setup_cents: 2500, discount_cents: 0, shipping_cents: 2500, tax_cents: 5330, tax_label: "HST 13% (Ontario)",
  total_cents: 46330, paid_cents: 46330, refunded_cents: 0, balance_cents: 0, etransfer_email: "hello@zillions.example.test", note: "Thank you for your order."
};

describe("customer invoice", () => {
  test("a paid invoice lists the lines, the tax by name and says it is paid", () => {
    const b = invoiceBody(base);
    expect(b).toContain("Invoice for order Z-10001");
    expect(b).toContain("24 x Tee, Black, screen print at $15.00 each plus $25.00 setup: $385.00");
    expect(b).toContain("HST 13% (Ontario): $53.30");
    expect(b).toContain("Paid in full by card. Thank you.");
    expect(b).not.toContain("GST/HST number");
  });
  test("an amount owing shows how to pay it", () => {
    const b = invoiceBody({ ...base, paid_cents: 20000, balance_cents: 26330, tax_number: "123456789 RT0001" });
    expect(b).toContain("Balance owing: $263.30");
    expect(b).toContain(`Pay by card from your order page: https://zillions.example.test/order/${"a".repeat(48)}`);
    expect(b).toContain("Interac e-Transfer to hello@zillions.example.test with Z-10001");
    expect(b).toContain("GST/HST number: 123456789 RT0001");
  });
  test("a store invoice carries only the store's name", () => {
    const b = invoiceBody({ ...base, seller: "Lake Print Co", store: true, seller_address: null, etransfer_email: null, note: null, contact: "hi@lakeprint.example.test", origin: "https://shop.lakeprint.example.test", paid_cents: 0, balance_cents: 46330 });
    expect(b).not.toMatch(/zillions/i);
    expect(b).not.toContain("e-Transfer");
  });
  test("the PDF is a PDF", () => {
    expect(Buffer.from(invoicePdf(base)).subarray(0, 8).toString("latin1")).toBe("%PDF-1.4");
  });
});
