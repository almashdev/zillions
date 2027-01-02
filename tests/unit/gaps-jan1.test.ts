import { expect, test } from "vitest";
import { SAMPLE_SENDER, sampleFor } from "../../emails/sample";
import { TEMPLATES } from "../../emails/templates";
import { layout } from "../../emails/theme";
import { extraUndo, extraWords, fixable, fixWords, type ExtraPayment, type StaffPayment } from "@/features/orders/payment-words";
import { chargeWords, type ShopCharge } from "@/features/shop/charges";
import { callFirst, wasCalled } from "@/features/staff/leads";
import { mailNote } from "@/features/staff/record-mail";

const mail = (code: string, v: object = {}) => layout(TEMPLATES[code]!.build({ ...sampleFor(code), ...v }, { origin: SAMPLE_SENDER.origin }), SAMPLE_SENDER).text;
const extra = (v: Partial<ExtraPayment>): ExtraPayment => ({ id: "1", method: "etransfer", ref: "CA12", amount_cents: 5000, returned_cents: 0, reason: "double", at: "2027-01-01T15:00:00Z", ...v });
const charge = (v: Partial<ShopCharge>): ShopCharge => ({ id: "1", kind: "charge", number: "FEE-1001", what: "Blanks", amount_cents: 4800, left_cents: 4800, status: "open", at: "2027-01-01T15:00:00Z", paid_at: null, why: null, waits: false, ...v });

test("a refund says how it was sent and what is still to pay (REQ-150)", () => {
  expect(mail("customer_payment_extra")).toContain("$150.00 arrived for order");
  expect(mail("customer_payment_extra")).toContain("gives it back, or credits it to another order of yours");
  expect(mail("customer_payment_extra", { on_order: null, why: "double", method: "card" })).toMatch(/but the order was paid already.*gives it back to the card you paid with/s);
  expect(mail("customer_payment_refunded")).toContain("It went by Interac e-Transfer.");
  const card = mail("customer_payment_refunded", { method: "card", left: "$12.00" });
  expect(card).toContain("goes back to the card you paid with");
  expect(card).toContain("$12.00 is still to pay on this order.");
  expect(mail("customer_payment_refunded", { over: true })).toContain("Your order stays as it is.");
  expect(mail("customer_payment_refunded")).not.toMatch(/still to pay/);
});
test("an e-Transfer above its order is put right as one, and can still turn out never to have arrived (REQ-150)", () => {
  const p: StaffPayment = { id: "1", kind: "payment", amount_cents: 50000, method: "etransfer", at: "", reference: "CA12", back_at: null, back_why: null, back_by: null };
  expect(fixWords(p, [extra({})])).toBe("$550.00, CA12 ($500.00 on this order, $50.00 above it)");
  expect(fixWords(p, [extra({ ref: "CA99" }), extra({ mistake: "Twice" })])).toBe("$500.00, CA12");
  expect([extra({}), extra({ returned_cents: 5000, credited_cents: 5000 }), extra({ returned_cents: 2000, credited_cents: 0 }), extra({ mistake: "Twice" }), extra({ method: "card" })].map(extraUndo)).toEqual([true, true, false, false, false]);
});
test("what is left of extra money, and who gives it back (REQ-150)", () => {
  expect(extraWords(extra({ returned_cents: 2000 }))).toContain("$30.00 waits to go back or to be credited.");
  expect(extraWords(extra({ returned_cents: 5000 }))).toContain("Nothing of it is left here.");
  expect(extraWords(extra({ returned_cents: 5000, mistake: "One zero too many" }))).toBe("$50.00 more never arrived (reference CA12): One zero too many");
  expect(mail("customer_payment_corrected", { extra: true, removed: "$50.00" })).toContain("it did not arrive, so nothing goes back");
  expect(extraWords(extra({ method: "card", ref: "pi_1" }))).toContain("Give it back in the card account");
});
test("a print shop reads what happened to a charge (REQ-150)", () => {
  expect(mail("shop_charge_paid")).toContain("came off your payout. It is paid.");
  expect(mail("shop_charge_paid", { part: "$10.00", left: "$8.00", how: "etransfer" })).toContain("$8.00 is still open");
  expect(mail("shop_charge_void", { taken: "$30.00" })).toContain("$30.00 of it was paid before and stays as it is.");
  expect(mail("shop_charge_void")).not.toContain("was paid before");
  expect(mail("shop_domain_ended", { void: "PLAN-1002" })).toContain("Payment PLAN-1002 is void. You owe nothing for it.");
  expect(mail("shop_domain_ended")).not.toContain("is void");
  const day = () => "January 1, 2027";
  expect(chargeWords(charge({ left_cents: 800 }), day)).toBe("$8.00 of $48.00 is open");
  expect(chargeWords(charge({ status: "paid", left_cents: 0, paid_at: "x" }), day)).toBe("Paid January 1, 2027");
  expect(chargeWords(charge({ status: "void", why: "Made by mistake" }), day)).toBe("Void: Made by mistake");
});
test("call first is a hint until somebody called, and an email that is not proven says so (REQ-150)", () => {
  expect(callFirst("+14165550123")).toContain("(416) 555-0123");
  expect(wasCalled([{ note: "Call: left a voicemail." }])).toBe(true);
  expect(wasCalled([{ note: "Call them tomorrow" }])).toBe(false);
  expect(wasCalled(null)).toBe(false);
  expect(mailNote({ proven: true, from: "a@example.test" })).toBeNull();
  expect(mailNote({ proven: false, from: "a@example.test" })).toContain("could not prove");
});
test("a credited payment is not offered to be put right (REQ-150)", () => {
  const p = { id: "1", kind: "payment", method: "etransfer" } as StaffPayment;
  expect(fixable({ status: "new", payments: [p, { ...p, id: "2", credit_from: "ZL-1" }] }).map((x) => x.id)).toEqual(["1"]);
});
