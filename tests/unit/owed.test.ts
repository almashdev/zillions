import { beforeEach, describe, expect, test, vi } from "vitest";

const at = vi.hoisted(() => ({ rows: [] as unknown[], provider: "airwallex" }));
vi.mock("@/server/db", () => ({ call: async (fn: string) => { if (fn !== "customer_owed") throw new Error(`not faked: ${fn}`); return at.rows; } }));
vi.mock("@/server/checkout", () => ({ checkoutProvider: () => at.provider, payForOrder: async () => "" }));
import { owedRows } from "@/server/owed";
import { quoteClosed, type PublicQuote } from "@/server/quotes";
import { SAVED, savedAs } from "@/server/quote-payload";
import { TEMPLATES } from "../../emails/templates";

const open = { number: "Z-1", token: "a".repeat(48), status: "new", cents: 5000, paid_cents: 0, charges: null, sent: false, etransfer_email: "pay@example.test", contact: "help@example.test" };
beforeEach(() => { at.provider = "airwallex"; at.rows = [open]; });

describe("Still to pay", () => {
  test("cards on: a button to the order's own page, which works the amount out again", async () => {
    expect(await owedRows("c", "t")).toEqual([expect.objectContaining({ title: "Order Z-1", cents: 5000, href: `/order/${open.token}`, how: null })]);
  });
  test("cards off: the row says how to send the e-Transfer, with the order number", async () => {
    at.provider = "off";
    expect((await owedRows("c", "t"))[0]!.how).toMatch(/^Send \$50\.00 by Interac e-Transfer to pay@example\.test, with Z-1 in the message/);
    at.rows = [{ ...open, etransfer_email: null }];
    expect((await owedRows("c", "t"))[0]!.how).toBe("Write to help@example.test with order Z-1 and we will send you a way to pay.");
  });
  test("an e-Transfer on its way is never asked for again", async () => { at.rows = [{ ...open, sent: true }]; expect((await owedRows("c", "t"))[0]!.how).toContain("You told us"); });
  test("a later charge is named", async () => { at.rows = [{ ...open, status: "in_production", paid_cents: 900, charges: ["Back print"] }]; expect((await owedRows("c", "t"))[0]!.note).toBe("Added to your order: Back print."); });
  test("no store, no rows", async () => { expect(await owedRows("c", undefined)).toEqual([]); });
});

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
