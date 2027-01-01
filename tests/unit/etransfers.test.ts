import { expect, test } from "vitest";
import { SAMPLE_SENDER, sampleFor } from "../../emails/sample";
import { TEMPLATES } from "../../emails/templates";
import { layout } from "../../emails/theme";
import { backWords, fixable, payWhat, type StaffPayment } from "@/features/orders/payment-words";
import { invoiceLabel, orderLabel } from "@/features/orders/OrderSummary";
import { orderLine, orderSteps, type Progress } from "@/lib/order-steps";

const mail = (code: string, v: object = {}) => layout(TEMPLATES[code]!.build({ ...sampleFor(code), ...v }, { origin: SAMPLE_SENDER.origin }), SAMPLE_SENDER);
const pay = (v: Partial<StaffPayment>): StaffPayment => ({ id: "1", kind: "payment", amount_cents: 1000, method: "etransfer", at: "2027-01-01T15:00:00Z", reference: "CA12", back_at: null, back_why: null, back_by: null, ...v });

test("an e-Transfer that did not work: why, how much, and the page with the steps (REQ-150)", () => {
  const m = mail("customer_etransfer_declined");
  expect(m.text).toContain("The security answer was not the one on your order page.");
  expect(m.text).toContain("$230.25 is still to pay");
  expect(m.html).toContain("?pay=etransfer");
});
test("a payment put right says what changed and that it takes no money (REQ-150)", () => {
  expect(mail("customer_payment_corrected").text).toContain("This change takes no money from you. $230.25 is to pay on this order.");
  expect(mail("customer_payment_corrected", { right_amount: "$23.00" }).text).toContain("The right amount is $23.00");
  expect(mail("customer_payment_corrected", { moved_to: "Z-10009" }).text).toContain("It was for your order Z-10009");
  expect(mail("customer_payment_corrected", { left: null, waits: false }).text).not.toMatch(/to pay/);
});
test("an order whose payment was taken back reads as waiting for the payment (REQ-150)", () => {
  const p = { status: "paid", held: true, updated_at: "2027-01-01", placed_at: "2027-01-01T15:00:00Z", paid_at: null, etransfer_sent_at: null, from_quote: false, proof: null, production_at: null, shipped_at: null, delivered_at: null, closed_at: null, reviewed: false, artwork_open: true } satisfies Progress;
  expect(orderLabel(p)).toBe("Waiting for payment");
  expect(orderLabel({ status: "paid" })).toBe("Paid");
  expect(orderLine(p, true)).toBe("Your order waits for its payment. It goes on as soon as the rest arrives.");
  expect(orderSteps(p, { expected_from: null, expected_to: null, tracking: null }).find((s) => s.key === "paid")!.state).toBe("now");
});
test("the invoices list never says Paid beside an open balance (REQ-150)", () => {
  const r = { status: "paid", paid_cents: 0, refunded_cents: 0, balance_cents: 9605 };
  expect(invoiceLabel(r)).toBe("Waiting for payment");
  expect(invoiceLabel({ ...r, paid_cents: 2000 })).toBe("Part paid");
  expect(invoiceLabel({ ...r, paid_cents: 9605, balance_cents: 0 })).toBe("Paid");
  expect(invoiceLabel({ ...r, status: "in_production" })).toBe("In production");
});
test("Finance puts right only an e-Transfer that is on the order now, also on a cancelled one (REQ-150)", () => {
  const back = pay({ id: "2", kind: "taken_back", back_at: "2027-01-02T15:00:00Z", back_by: "Ina", back_why: "Wrong order" });
  expect(fixable({ status: "paid", payments: [pay({}), back, pay({ id: "3", method: "card" }), pay({ id: "4", kind: "refund" })] }).map((p) => p.id)).toEqual(["1"]);
  expect(fixable({ status: "cancelled", payments: [pay({})] })).toHaveLength(1);
  expect(fixable({ status: "refunded", payments: [pay({})] })).toEqual([]);
  expect(`${payWhat(back)}. ${backWords(back, "today")}`).toBe("Payment, e-Transfer CA12. Taken back today by Ina: Wrong order");
});
