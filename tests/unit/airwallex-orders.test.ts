import { beforeEach, describe, expect, test, vi } from "vitest";
import { airwallexAdapter, type AirwallexApi } from "@almash/kit/payments";

type AwxIntent = Awaited<ReturnType<AirwallexApi["intent"]>>;

// The card side of an order against a faked Airwallex: a lost webhook never loses a paid order, and a card form of an
// order that was paid another way, cancelled or repriced never takes money (or, when it did, tells the database).
const db = vi.hoisted(() => ({ order: { id: "11111111-1111-4111-8111-111111111111", number: "Z-1", token: "a".repeat(48), status: "new", due: 5000, intent: null as string | null },
  forms: new Map<string, { closed: boolean }>(), applied: [] as Array<Record<string, unknown>>, paid: new Set<string>(), planRefunds: [] as unknown[], told: [] as Array<Record<string, unknown>> }));
vi.mock("@/server/db", () => ({ callNamed: async (fn: string, a: { p: { intent_id: string } }) => { if (fn !== "refund_event") throw new Error(`not faked: ${fn}`); db.planRefunds.push(a.p); return a.p.intent_id === "int_plan" ? "row" : null; },
  call: async (fn: string, ...a: unknown[]) => {
  const o = db.order, owed = () => (["cancelled", "refunded"].includes(o.status) ? 0 : o.due);
  if (fn === "order_card") return { status: o.status, due_cents: owed(), intent_id: o.intent };
  if (fn === "order_by_token") return { id: o.id, number: o.number, status: o.status, owed_cents: owed() };
  if (fn === "order_set_session") { o.intent = String(a[1]); if (!db.forms.has(o.intent)) db.forms.set(o.intent, { closed: false }); return null; }
  if (fn === "card_forms_due") return [...db.forms].filter(([, f]) => !f.closed).map(([intent_id]) => ({ intent_id, status: o.status, due_cents: o.due, keep: owed() > 0 && intent_id === o.intent }));
  if (fn === "card_form_closed") { const f = db.forms.get(String(a[0])); if (f) f.closed = true; return null; }
  if (fn === "stripe_event_apply") {
    const p = a[0] as Record<string, unknown>; db.applied.push(p);
    if (p.type !== "payment_intent.succeeded") return { ok: true, applied: true };
    if (db.paid.has(String(p.payment_intent))) return { ok: true, applied: false, reason: "already_paid" };
    if (owed() <= 0) return { ok: true, applied: false, reason: "extra_payment" };
    if (p.amount_cents !== o.due) return { ok: true, applied: false, reason: "amount_mismatch" };
    db.paid.add(String(p.payment_intent)); o.status = "paid"; o.due = 0; return { ok: true, applied: true, status: "paid" };
  }
  if (fn === "card_payment_refused") { db.told.push(a[0] as Record<string, unknown>); return { alerted: false }; }
  throw new Error(`not faked: ${fn}`);
} }));

const api = { intents: new Map<string, AwxIntent>(), keys: new Map<string, string>(), refunds: [] as Array<{ status: string; amount: number }>, down: false, payOnCancel: false };
const fake = {
  async createIntent(r: Record<string, unknown>) {
    const k = String(r.request_id); if (api.keys.has(k)) return api.intents.get(api.keys.get(k)!)!;
    const id = `int_${api.intents.size + 1}`;
    api.intents.set(id, { id, status: "REQUIRES_PAYMENT_METHOD", amount: Number(r.amount), currency: "CAD", client_secret: `sec_${id}`, request_id: k, merchant_order_id: r.merchant_order_id, metadata: r.metadata as Record<string, string>, created_at: new Date().toISOString() } as AwxIntent);
    api.keys.set(k, id); return api.intents.get(id)!;
  },
  async intent(id: string) { if (api.down) throw new Error("no answer"); const i = api.intents.get(id); if (!i) throw Object.assign(new Error("not found"), { status: 404 }); return i; },
  async intents(q: { merchant_order_id?: string }) { return { items: [...api.intents.values()].filter((i) => i.merchant_order_id === q.merchant_order_id), has_more: false }; },
  async cancel(id: string) { const i = api.intents.get(id)!; if (api.payOnCancel) { pay(id); throw new Error("already paid"); } i.status = "CANCELLED"; return i; },
  async refunds() { return { items: api.refunds, has_more: false }; }
} as unknown as AirwallexApi;
const pay = (id: string) => { const i = api.intents.get(id)!; i.status = "SUCCEEDED"; i.captured_amount = i.amount; };
const a = airwallexAdapter(fake, { env: "demo", descriptor: "T", brand: "T", customerPrefix: "T" });
const o = db.order, order = { id: o.id, number: o.number };
const load = () => import("../../src/server/airwallex");

beforeEach(() => {
  Object.assign(o, { status: "new", due: 5000, intent: null }); db.forms.clear(); db.applied.length = 0; db.paid.clear(); db.told.length = 0;
  api.intents.clear(); api.keys.clear(); api.refunds = []; api.down = false; api.payOnCancel = false;
  (globalThis as unknown as { __zilAwx: unknown }).__zilAwx = { provider: "airwallex", adapter: a, webhookSecret: "s" };
});

describe("the card payment of an order", () => {
  test("one payment per order and amount; the open one is used again", async () => {
    const { orderIntent } = await load();
    const i = (await orderIntent(a, order))!;
    expect((await orderIntent(a, order))!.id).toBe(i.id);
    expect(i.amountCents).toBe(5000);
    expect(i.clientSecret).toBeTruthy();
  });
  test("an order opened again after its card form ran out takes the payment; the old one is closed first (REQ-1309)", async () => {
    const { orderIntent, settleOrderCard } = await load();
    for (const status of ["REQUIRES_PAYMENT_METHOD", "REQUIRES_CUSTOMER_ACTION"]) {
      const old = (await orderIntent(a, order))!;
      Object.assign(api.intents.get(old.id)!, { status, created_at: new Date(Date.now() - 55 * 60_000).toISOString() });
      const next = (await orderIntent(a, order))!;
      expect(next.id).not.toBe(old.id);
      expect(next).toMatchObject({ amountCents: 5000, status: "requires_payment_method" });
      expect(next.clientSecret).toBeTruthy();
      expect(api.intents.get(old.id)!.status).toBe("CANCELLED");
      expect((await orderIntent(a, order))!.id).toBe(next.id);
    }
    pay(String(o.intent));
    expect(await settleOrderCard(o.token)).toEqual({ ok: true });
    expect(db.applied).toHaveLength(1);
  });
  test("a card window that did not open is told under the order's number, while it is unpaid", async () => {
    const { orderCardTrouble } = await load();
    await orderCardTrouble(o.token, "empty"); await orderCardTrouble(o.token, "not_loaded");
    expect(db.told).toMatchObject([{ key: "Z-1", url: "/staff/orders" }, { key: "Z-1" }]);
    await orderCardTrouble(o.token, "constructor"); await orderCardTrouble("nonsense", "empty");
    o.status = "paid"; o.due = 0; await orderCardTrouble(o.token, "empty");
    expect(db.told).toHaveLength(2);
  });
  test("a card payment of an old amount never leaves the order without a way to pay", async () => {
    const { orderIntent } = await load();
    const i = (await orderIntent(a, order))!; pay(i.id);
    o.due = 3000; // Finance recorded a part before the card payment was read
    const next = (await orderIntent(a, order))!;
    expect(next.id).not.toBe(i.id);
    expect(next.amountCents).toBe(3000);
    expect(next.clientSecret).toBeTruthy();
    expect(db.applied.length).toBe(1);
  });
  test("the browser closed after paying and the webhook was lost: the tick settles the order", async () => {
    const { orderIntent, checkCardForms } = await load();
    const i = (await orderIntent(a, order))!; pay(i.id);
    await checkCardForms();
    expect(o.status).toBe("paid");
    expect(db.forms.get(i.id)!.closed).toBe(true);
    await checkCardForms();
    expect(db.applied).toHaveLength(1);
  });
  test("the order page settles it too, and never opens a second form", async () => {
    const { orderIntent } = await load();
    const i = (await orderIntent(a, order))!; pay(i.id);
    expect((await orderIntent(a, order))!.status).toBe("succeeded");
    expect(o.status).toBe("paid");
    expect(await orderIntent(a, order)).toBeNull();
    expect(api.intents.size).toBe(1);
  });
  test("paid by e-Transfer or cancelled: the old card form is closed and cannot be paid", async () => {
    const { orderIntent, afterStaffAction } = await load();
    const i = (await orderIntent(a, order))!;
    o.status = "paid"; o.due = 0;
    await afterStaffAction("order_payment", { id: o.id, do: "payment" });
    expect(api.intents.get(i.id)!.status).toBe("CANCELLED");
    expect(db.forms.get(i.id)!.closed).toBe(true);
    expect(db.applied).toHaveLength(0);
  });
  test("a customer who pays the moment it closes: the payment is given to the database, not lost", async () => {
    const { orderIntent, checkCardForms } = await load();
    const i = (await orderIntent(a, order))!;
    o.status = "cancelled"; api.payOnCancel = true;
    await checkCardForms();
    expect(db.applied).toEqual([expect.objectContaining({ type: "payment_intent.succeeded", payment_intent: i.id, amount_cents: 5000 })]);
  });
  test("a new total closes the form of the old one, and a total used before opens a fresh one", async () => {
    const { orderIntent, checkCardForms } = await load();
    const first = (await orderIntent(a, order))!;
    o.due = 6000;
    const second = (await orderIntent(a, order))!;
    expect(second.amountCents).toBe(6000);
    await checkCardForms();
    expect(api.intents.get(first.id)!.status).toBe("CANCELLED");
    expect(api.intents.get(second.id)!.status).toBe("REQUIRES_PAYMENT_METHOD");
    o.due = 5000;
    const third = (await orderIntent(a, order))!;
    expect(third.id).not.toBe(first.id);
    expect(third.clientSecret).toBeTruthy();
  });
  test("the rest of a paid order has a payment of its own, also when the same amount was paid before (REQ-112)", async () => {
    const { orderIntent, settleOrderCard } = await load();
    const seen = new Set<string>();
    for (const due of [5000, 5000, 1200, 5000]) {
      o.due = due;   // the first payment, then a price that went up three times
      const i = (await orderIntent(a, order))!;
      expect(i).toMatchObject({ amountCents: due, status: "requires_payment_method" });
      expect((await orderIntent(a, order))!.id).toBe(i.id);
      expect(seen.has(i.id)).toBe(false);
      seen.add(i.id); pay(i.id);
      expect(await settleOrderCard(o.token)).toEqual({ ok: true });
      expect(await orderIntent(a, order)).toBeNull();
    }
    expect(db.paid.size).toBe(4);
  });
  test("a balance that changed closes the form of the old amount", async () => {
    const { orderIntent, afterStaffAction } = await load();
    o.status = "shipped"; o.due = 2000;
    const old = (await orderIntent(a, order))!;
    o.due = 2500; await afterStaffAction("order_charge", { id: o.id });
    expect(api.intents.get(old.id)!.status).toBe("CANCELLED");
    expect((await orderIntent(a, order))!.amountCents).toBe(2500);
  });
  test("Airwallex does not answer: the form stays open for the next turn, and the job says so", async () => {
    const { orderIntent, checkCardForms } = await load();
    const i = (await orderIntent(a, order))!; pay(i.id); api.down = true;
    await expect(checkCardForms()).rejects.toThrow("1 of 1");
    expect(db.forms.get(i.id)!.closed).toBe(false);
    api.down = false; await checkCardForms();
    expect(o.status).toBe("paid");
  });
  test("the card form says yes: the payment is read again, and the browser's word alone pays nothing", async () => {
    const { orderIntent, settleOrderCard } = await load();
    const i = (await orderIntent(a, order))!;
    expect(await settleOrderCard(o.token)).toMatchObject({ ok: false });
    pay(i.id);
    expect(await settleOrderCard(o.token)).toEqual({ ok: true });
    o.status = "cancelled";
    expect(await settleOrderCard(o.token)).toMatchObject({ ok: false, message: expect.stringContaining("cancelled") });
  });
  test("a refund the bank sends back is applied again with the lower total", async () => {
    const { applyRefund } = await load();
    api.refunds = [{ status: "RECEIVED", amount: 10 }];
    await applyRefund(a, "rf_1", "int_1");
    api.refunds = [{ status: "FAILED", amount: 10 }];
    await applyRefund(a, "rf_1", "int_1");
    expect(db.applied.map((x) => x.amount_cents)).toEqual([1000, 0]);
    expect(new Set(db.applied.map((x) => x.id)).size).toBe(2);
  });
  test("a refund of a plan payment stays with the plan and never touches an order (REQ-039)", async () => {
    const { applyRefund } = await load();
    api.refunds = [{ id: "rf_9", status: "ACCEPTED", amount: 15 }] as never;
    expect(await applyRefund(a, "rf_9", "int_plan")).toMatchObject({ applied: true, plan: true });
    api.refunds = [{ id: "rf_9", status: "FAILED", amount: 15 }] as never;
    expect(await applyRefund(a, "rf_9", "int_plan")).toMatchObject({ applied: true, plan: true });
    expect(db.planRefunds.slice(-2)).toMatchObject([{ status: "succeeded" }, { status: "failed" }]);
    expect(db.planRefunds.at(-2)).toMatchObject({ refund_id: "rf_9", amount: 1500, status: "succeeded" });
    expect(db.applied).toHaveLength(0);
  });
});
