import { describe, expect, test } from "vitest";
import { orderLine, orderSteps, type Progress } from "@/lib/order-steps";
import { bySize, sizeText } from "@/lib/sizes";
import { trackingLink } from "@/lib/tracking";
import { edgeCache } from "@/lib/edge-cache";

const T = "2026-12-01T15:00:00Z";
const p = (o: Partial<Progress> = {}): Progress => ({ status: "new", updated_at: T, placed_at: T, paid_at: null, etransfer_sent_at: null, from_quote: false, proof: null, production_at: null, shipped_at: null, delivered_at: null, closed_at: null, reviewed: false, artwork_open: true, ...o });
const none = { expected_from: "2026-12-10", expected_to: "2026-12-15", tracking: null };
const state = (x: Progress) => orderSteps(x, none).map((s) => s.state);

describe("the order timeline", () => {
  test("one step is now, everything before it is done and after it is later", () => {
    expect(state(p())).toEqual(["done", "now", "later", "later", "later", "later"]);
    expect(state(p({ status: "paid", paid_at: T }))).toEqual(["done", "done", "now", "later", "later", "later"]);
    expect(state(p({ status: "in_production", paid_at: T, proof: { version: 1, status: "approved", sent_at: T, decided_at: T }, production_at: T }))).toEqual(["done", "done", "done", "now", "later", "later"]);
    expect(state(p({ status: "delivered", paid_at: T, production_at: T, shipped_at: T, delivered_at: T }))).toEqual(Array(6).fill("done"));
    expect(state(p({ status: "delivered" }))).toEqual(Array(6).fill("done"));   // an order moved on with no times recorded
  });
  test("no delivery date is shown before the order is paid", () => {
    expect(orderSteps(p(), none).at(-1)!.text).not.toMatch(/December/);
    expect(orderSteps(p({ status: "paid", paid_at: T }), none).at(-1)!.text).toBe("Expected December 10, 2026 to December 15, 2026");
  });
  test("a delivered order is not told that its receipt is on the way", () => {
    expect(orderLine(p({ status: "delivered" }), false)).toBe("Your order was delivered. Enjoy it.");
    expect(orderLine(p(), true)).toMatch(/e-Transfer/);
    expect(orderLine(p(), false)).not.toMatch(/e-Transfer/);
  });
});

test("sizes read smallest first and empty sizes are left out", () => {
  expect(["2XL", "S", "XL", "M", "10", "L", "8", "XS"].sort(bySize)).toEqual(["XS", "S", "M", "L", "XL", "2XL", "8", "10"]);
  expect(sizeText({ L: 8, M: 12, S: 0 })).toBe("M x 12, L x 8");
});

test("only a tracking number of a known shape becomes a link", () => {
  expect(trackingLink("1Z999AA10123456784")?.carrier).toBe("UPS");
  expect(trackingLink("1234 5678 9012 3456")?.url).toContain("1234567890123456");
  expect(trackingLink("AB123456789CA")?.carrier).toBe("Canada Post");
  for (const x of [null, "", "PUR123", "javascript:alert(1)", "12345"]) expect(trackingLink(x)).toBeNull();
});

test("no page opened by a private link is kept at the edge", () => {
  for (const x of ["/sizes/abc", "/sizes/manage/abc", "/cart/shared/abc", "/review/abc", "/notifications/abc", "/partner/abc", "/order/abc", "/q/abc"]) expect(edgeCache('GET', x, null), x).toBeNull();
  expect(edgeCache("GET", "/faq", null)).not.toBeNull();
});
