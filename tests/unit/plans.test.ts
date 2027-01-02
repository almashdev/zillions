import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakePayments, type PaymentsAdapter } from "@almash/kit/payments";
import { planAction, type PlanData } from "@almash/kit/plans";
import printShopGuide from "../../docs/guides/content/print-shop.json";
import { appGuideBody, planName, planState, shopPlan, type PlanStore } from "@/features/shop/plan-words";

// REQ-039: what the screens say about Free and Pro, and what the server does with a payment, a refusal, and cards switched off.
const st = vi.hoisted(() => ({ calls: [] as Array<[string, unknown]>, paid: false, link: null as null | Record<string, unknown>, ctx: null as unknown, rate: true, fake: true, awx: null as unknown, cancelled: [] as unknown[], told: [] as unknown[] }));
vi.mock("@/server/env", () => ({ env: { get paymentsFake() { return st.fake; }, origin: "https://zillions.example.test" } }));
vi.mock("@/server/session", () => ({ allowed: async () => st.rate }));
vi.mock("@/server/airwallex", () => ({ airwallexOnly: () => st.awx, cardRefused: async (r: unknown) => { st.told.push(r); } }));
vi.mock("@/integrations/subscriptions", () => ({ subscriptions: () => ({ cancel: async (...a: unknown[]) => { st.cancelled.push(a); return { id: "sub_1", status: "active", cancelAtPeriodEnd: true, periodEnd: null, customerId: null }; } }) }));
const named = async (fn: string, a: Record<string, unknown> = {}) => {
  st.calls.push([fn, a]);
  if (fn === "plan_start") { const p = a.p as Record<string, string>; st.link = { token: p.token_sha256 }; return { paid: false, payreq_id: "11111111-1111-4111-8111-111111111111", reference: "PLAN-1001", amount_cents: 1500, currency: "cad", title: "Pro plan, one month", customer_id: null }; }
  if (fn === "payreq_attach") { st.link!.intent = a.p_intent; return null; }
  if (fn === "payreq_facts") return st.link && a.p_token_sha256 === st.link.token ? { id: "11111111-1111-4111-8111-111111111111", reference: "PLAN-1001", party_id: "t", kind: "charge", amount_cents: 1500, reason: "Pro plan, one month", status: st.link.status ?? "open", expires_at: "2027-01-01", intent_id: st.link.intent } : null;
  if (fn === "payreq_settle") { const i = a.p_intent as { status: string }; if (i.status !== "succeeded") return { ok: false, reason: i.status === "requires_capture" ? "not_confirmed" : "declined" }; st.link!.status = "paid"; return { ok: true, payment_id: "p" }; }
  if (fn === "plan_settle") { return { paid: st.paid }; }
  if (fn === "plan_cancel") return { ok: true, status: "active", period_end: "2027-01-15T17:00:00Z" };
  if (fn === "plan_resume") return { ok: true, period_end: "2027-01-15T17:00:00Z" };
  if (fn === "plan_sweep") return { ended: 0, settled: 0 };
  if (fn === "plan_renew_claim") return [];
  return null;
};
vi.mock("@/server/db", () => ({ callNamed: (fn: string, a: Record<string, unknown>) => named(fn, a), clearCache: () => {}, dbMessage: (e: Error) => e.message,
  call: async (fn: string, ...a: unknown[]) => { st.calls.push([fn, a]); if (fn === "store_domain_context") { if (st.ctx instanceof Error) throw st.ctx; return st.ctx; } return null; } }));
let pay: PaymentsAdapter;
vi.mock("@/server/fulfilment", () => ({ payDb: { rpc: (fn: string, a: Record<string, unknown>) => named(fn, a) }, payments: () => pay }));
const lib = () => import("../../src/server/plans");

beforeEach(() => { Object.assign(st, { calls: [], paid: true, link: null, rate: true, fake: true, awx: null, cancelled: [], told: [], ctx: { tenant_id: "t1", shop: "Lake", email: "lake@example.test", old_plan: false, sub_id: null, status: null } }); pay = fakePayments(); });
const did = (fn: string) => st.calls.filter(([f]) => f === fn).length;

describe("the owner's button", () => {
  test("Upgrade opens a pay page on this site, for the price the database gives", async () => {
    const { shopPlanDo, payLink } = await lib();
    const r = await shopPlanDo("me", "choose");
    expect(r.path).toMatch(/^\/pay\/[A-Za-z0-9_-]{43}$/);
    expect(await payLink(r.path!.slice(5))).toMatchObject({ status: "open", amountCents: 1500, title: "Pro plan, one month" });
  });
  test("with cards off nothing is started and nothing is asked of the database", async () => {
    st.fake = false;
    const { shopPlanDo, CARDS_OFF, runPlans } = await lib();
    expect(await shopPlanDo("me", "choose")).toEqual({ ok: false, message: CARDS_OFF });
    expect(await shopPlanDo("me", "pay")).toEqual({ ok: false, message: CARDS_OFF });
    expect(st.calls).toHaveLength(0);
    await runPlans();
    expect([did("plan_sweep"), did("plan_renew_claim")]).toEqual([1, 0]);   // plans still end, nobody is charged
  });
  test("the database's refusal reaches the shop, and no payment is made", async () => {
    st.ctx = new Error("Your own domain is already on.");
    const { shopPlanDo } = await lib();
    expect(await shopPlanDo("me", "choose")).toEqual({ ok: false, message: "Your own domain is already on." });
    expect(did("plan_start")).toBe(0);
  });
  test("too many tries stop before the database", async () => { st.rate = false; expect((await (await lib()).shopPlanDo("me", "choose")).ok).toBe(false); expect(st.calls).toHaveLength(0); });
  test("stop and keep say the day", async () => {
    const { shopPlanDo } = await lib();
    expect((await shopPlanDo("me", "cancel")).message).toContain("January 15, 2027");
    expect((await shopPlanDo("me", "resume")).message).toContain("January 15, 2027");
    expect(st.cancelled).toHaveLength(0);
  });
  test("a plan of the first version is stopped where it is billed, never as a kit plan", async () => {
    st.ctx = { tenant_id: "t1", shop: "Lake", email: "l@example.test", old_plan: true, sub_id: "sub_1", status: "active" };
    expect((await (await lib()).shopPlanDo("me", "cancel")).ok).toBe(true);
    expect(st.cancelled).toEqual([["sub_1", true]]);
    expect([did("plan_cancel"), did("store_domain_event")]).toEqual([0, 1]);
  });
});

describe("the pay page", () => {
  const open = async () => (await (await lib()).shopPlanDo("me", "choose")).path!.slice(5);
  test("a good card pays once; the link is used up", async () => {
    const { payLink, testPay } = await lib(), t = await open();
    expect(await testPay(t, true)).toEqual({ ok: true });
    expect(did("plan_settle")).toBe(1);
    expect((await payLink(t))!.status).toBe("paid");
  });
  test("a refused card says so, charges nothing, and the same link can be tried again", async () => {
    const { payLink, testPay } = await lib(), t = await open();
    const r = await testPay(t, false);
    expect(r.ok).toBe(false); expect(r.message).toBeTruthy(); expect(did("plan_settle")).toBe(0);
    expect((await payLink(t))!.status).toBe("open");
    expect((await testPay(t, true)).ok).toBe(true);
  });
  test("money for a plan that was over is never called paid", async () => {
    st.paid = false;
    const { payLink, testPay, RETURNED } = await lib(), t = await open();
    expect(await testPay(t, true)).toEqual({ ok: false, message: RETURNED });
    expect((await payLink(t))!.status).toBe("returned");
  });
  // a form that ran out: the processor gives the payment with no secret and a new one under the same key (kit airwallex.ts)
  const lapse = () => {
    const real = pay, old = String(st.link!.intent), read = real.retrieveIntent.bind(real), make = real.createIntent.bind(real);
    pay = Object.assign(Object.create(real) as PaymentsAdapter, {
      retrieveIntent: async (id: string) => { const i = await read(id); return id === old ? { ...i, clientSecret: null } : i; },
      createIntent: (i: Parameters<PaymentsAdapter["createIntent"]>[0]) => make({ ...i, idempotencyKey: `${i.idempotencyKey}:next` }) });
    return { old, read };
  };
  test("a link opened after its card form ran out takes the payment, once, and the old one is closed (REQ-1309)", async () => {
    const { payLink, testPay } = await lib(), t = await open(), { old, read } = lapse();
    const p = (await payLink(t))!;
    expect(p).toMatchObject({ status: "open", amountCents: 1500 });
    expect(p.checkoutToken).toBeTruthy();
    expect(st.link!.intent).not.toBe(old);
    expect((await read(old)).status).toBe("canceled");
    expect((await read(String(st.link!.intent))).amountCents).toBe(1500);
    expect(await testPay(t, true)).toEqual({ ok: true });
    expect((await payLink(t))!.status).toBe("paid");
  });
  test("a payment that went through while nobody looked is settled, and no second one is made", async () => {
    const { payLink } = await lib(), t = await open(), id = String(st.link!.intent);
    await (pay as unknown as { confirm(i: string, c: { number: string }): Promise<unknown> }).confirm(id, { number: "4242424242424242" });
    lapse();
    expect((await payLink(t))!.status).toBe("paid");
    expect(st.link!.intent).toBe(id);
    expect(did("plan_settle")).toBe(1);
  });
  test("the processor does not answer: the page has no form and never says closed or paid", async () => {
    const { payLink } = await lib(), t = await open();
    pay = Object.assign(Object.create(pay) as PaymentsAdapter, { retrieveIntent: async () => { throw new Error("no answer"); } });
    expect(await payLink(t)).toMatchObject({ status: "open", checkoutToken: null });
  });
  test("a card window that did not open is told for an open link only, and only in words we know", async () => {
    const { payTrouble } = await lib(), t = await open();
    expect(await payTrouble(t, "empty")).toBe(true);
    expect(st.told).toMatchObject([{ key: "PLAN-1001", reference: "PLAN-1001" }]);
    expect([await payTrouble(t, "<b>hello</b>"), await payTrouble("x".repeat(43), "empty")]).toEqual([false, false]);
    st.link!.status = "paid";
    expect(await payTrouble(t, "empty")).toBe(false);
    expect(st.told).toHaveLength(1);
  });
  test("an unknown link is nothing; an old one is closed", async () => {
    const { payLink } = await lib(), t = await open();
    expect(await payLink("x".repeat(43))).toBeNull(); expect(await payLink("../etc")).toBeNull();
    st.link!.status = "expired";
    expect((await payLink(t))!.status).toBe("closed");
  });
  test("the webhook settles a pay link by its id and leaves every other payment alone", async () => {
    const { settlePayIntent, testPay } = await lib(), t = await open();
    expect(await settlePayIntent(pay, { id: "int_1", metadata: { order_id: "o" } })).toBeNull();
    expect(await settlePayIntent(pay, { id: "int_1", metadata: { payment_request_id: "nonsense" } })).toBeNull();
    await testPay(t, true);
    expect(await settlePayIntent(pay, { id: String(st.link!.intent), metadata: { payment_request_id: "11111111-1111-4111-8111-111111111111", reference: "PLAN-1001" } })).toEqual({ ok: true, applied: true, plan: true });
  });
});

const plans: PlanData["plans"] = [
  { key: "free", family: "site", name: "Free", blurb: "", price_cents: 0, period: "month", active: true, features: [], limits: {} },
  { key: "pro", family: "site", name: "Pro", blurb: "", price_cents: 1500, period: "month", active: true, features: ["own_domain"], limits: {} }];
const store = (o: Partial<PlanStore> = {}, sub: Partial<NonNullable<PlanData["subscription"]>> | null = null): PlanStore => ({ is_active: true, custom_domain: "shop.example.test", domain_status: "verified", old_plan: false,
  plans: { on: true, currency: "cad", grace_days: 7, plans, current: sub ? "pro" : "free", card: null, receipts: [],
    subscription: sub && { plan: "pro", status: "active", source: "card", price_cents: 1500, period: "month", period_end: "2027-01-15T17:00:00Z", cancel_at_period_end: false, grace_until: null, paying: false, live: true, ...sub } }, ...o });
const acts = (s: PlanStore, cards = true) => {
  const { data: d, note } = shopPlan(s, cards), act = (x: PlanData["plans"][number]) => { const what = planAction(d, x); return what === "pay" && !cards ? null : what; };
  return { free: act(d.plans[0]!), pro: act(d.plans[1]!), note, now: d.current };
};

describe("what the plan card offers", () => {
  test("Upgrade only with cards on, the store open and its domain proven", () => {
    expect(acts(store())).toEqual({ free: null, pro: "choose", note: null, now: "free" });
    expect(acts(store(), false)).toMatchObject({ pro: null, note: expect.stringContaining("not open yet") });
    expect(acts(store({ custom_domain: null, domain_status: "none" }))).toMatchObject({ pro: null, note: expect.stringContaining("write your own domain") });
    expect(acts(store({ domain_status: "pending" }))).toMatchObject({ pro: null, note: expect.stringContaining("DNS record") });
    expect(acts(store({ is_active: false }))).toMatchObject({ pro: null, note: expect.stringContaining("switched off") });
  });
  test("one step for each state of a plan", () => {
    expect(acts(store({}, {}))).toMatchObject({ free: "cancel", pro: null, now: "pro" });
    expect(acts(store({}, { cancel_at_period_end: true }))).toMatchObject({ free: null, pro: "resume" });
    expect(acts(store({}, { status: "past_due", grace_until: "2027-01-20T17:00:00Z" }))).toMatchObject({ free: "cancel", pro: "pay", note: null });
    expect(acts(store({}, { status: "past_due" }), false)).toMatchObject({ pro: null, note: expect.stringContaining("not open yet") });
    expect(acts(store({}, { source: "granted", period_end: null }), false)).toEqual({ free: null, pro: null, note: null, now: "pro" });
  });
  test("a plan of the first version shows as Pro and sells nothing", () => expect(acts(store({ old_plan: true }))).toEqual({ free: null, pro: null, note: null, now: "pro" }));
  test("staff read each state in a few words", () => {
    expect(planState({ ...store(), domain_sub_status: null })).toBe("Free");
    expect(planState({ ...store({}, { source: "granted" }), domain_sub_status: null })).toBe("Pro, included");
    expect(planState({ ...store({}, {}), domain_sub_status: null })).toBe("Pro at $15, renews January 15, 2027");
    expect(planState({ ...store({ old_plan: true }), domain_sub_status: "past_due" })).toContain("in grace");
  });
});

describe("the app names the plan and sells none", () => {
  test("the plan name only", () => {
    expect(planName(store())).toBe("Free");
    expect(planName(store({}, {}))).toBe("Pro");
    expect(planName(store({ old_plan: true }))).toBe("Pro");
  });
  test("no price or payment step in the guide the app shows", () => {
    const app = printShopGuide.sections.map((x) => appGuideBody(x.body_md)).join("\n");
    expect(app).toContain("Plans are managed on your account page on the website.");
    expect(app).not.toMatch(/\bPro\b|CA\$|pay by card|another card|payment page/);
  });
});
