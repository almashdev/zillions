import { expect, test, vi } from "vitest";

const at = vi.hoisted(() => ({ store: null as { id: string } | null, asked: [] as unknown[][] }));
vi.mock("@/server/checkout", () => ({ checkoutProvider: () => "airwallex", payForOrder: async () => "" }));
vi.mock("@/server/tenant", () => ({ currentTenant: async () => at.store }));
vi.mock("@/server/db", () => ({ call: async (...a: unknown[]) => { at.asked.push(a); return ["asked"]; } }));
import { myNotices, myOrders, readMyNotices } from "@/server/my-orders";
import { quoteClosed, type PublicQuote } from "@/server/quotes";
import { SAVED, savedAs } from "@/server/quote-payload";
import { refundWarning } from "@/features/orders/payment-words";
import { TEMPLATES } from "../../emails/templates";

test("a closed quote says what happened, an open one says nothing", () => {
  const q = { status: "sent", expires_at: "2026-12-01", order_status: null } as PublicQuote, day = () => "December 1, 2026";
  expect(quoteClosed(q, day)).toBeNull();
  expect(quoteClosed({ ...q, status: "expired" }, day)).toContain("expired on December 1, 2026");
  for (const status of ["declined", "withdrawn"] as const) expect(quoteClosed({ ...q, status }, day)).toBeTruthy();
  expect(quoteClosed({ ...q, status: "approved", order_status: "new" }, day)).toBeNull();
  expect(quoteClosed({ ...q, status: "approved", order_status: "cancelled" }, day)).toContain("cancelled");
});
test("saving a quote says whether the customer was emailed", () => {
  expect(SAVED[savedAs({ version: 2 }, true)]).toContain("by email"); expect(SAVED[savedAs({ version: 2 }, false)]).toContain("not emailed");
  expect(savedAs({ message: "Nothing changed, so nothing was sent." }, true)).toBe("same"); expect(savedAs({}, true)).toBe("draft");
});
test("the price email says what changed, the new total and what is left or comes back", () => {
  const ctx = { origin: "https://zillions.example.test" }, vars = { order_number: "Z-1", order_token: "a".repeat(48), what: "Back print, $60.00 more before tax", old_total: "$100.00", total: "$167.80", paid: "$100.00" };
  const of = (v: object) => JSON.stringify(TEMPLATES.customer_order_price_changed!.build({ ...vars, ...v }, ctx));
  expect(of({ left: "$67.80" })).toMatch(/Back print, \$60\.00 more before tax.*Left to pay.*\$67\.80.*See your order and pay/);
  expect(of({ credit: "$20.00" })).toMatch(/Comes back to you.*\$20\.00/); expect(of({ credit: "$20.00" })).not.toContain("Left to pay");
  const part = JSON.stringify(TEMPLATES.customer_payment_receipt!.build({ ...vars, received: "$30.00", left: "$37.80" }, ctx));
  expect(part).toContain("your payment of $30.00"); expect(part).toContain("$37.80 is still to pay");
});
test("a customer's orders and updates are those of the store of the page, and of none on an unknown host", async () => {
  expect(await myOrders("c")).toEqual([]); expect((await myNotices("c", 5)).rows).toEqual([]); await readMyNotices("c");
  expect(at.asked).toEqual([]);
  at.store = { id: "s" };
  await myOrders("c", "Z-1"); await myNotices("c", 5); await readMyNotices("c");
  expect(at.asked).toEqual([["customer_orders", "c", "Z-1", "s"], ["customer_notices", "c", 5, "s"], ["customer_notices_read", "c", "s"]]);
});
test("the refund form warns when no lower price waits for its refund", () => {
  expect(refundWarning({ status: "paid", credit_cents: 0 })).toContain("does not owe it again");
  for (const o of [{ status: "paid", credit_cents: 2260 }, { status: "cancelled", credit_cents: 0 }]) expect(refundWarning(o)).toBeNull();
});
