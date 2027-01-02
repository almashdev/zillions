import { joinDue } from "@almash/kit/email";
import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { BRAND, layout, type Sender } from "../../emails/theme";
import { GO_ALONE, TEMPLATES, TEMPLATE_CODES, together } from "../../emails/templates";
import { SAMPLE, SAMPLE_SENDER, sampleFor } from "../../emails/sample";
import { privateName } from "@almash/kit/seo";

const sender: Sender = SAMPLE_SENDER;
const vars = SAMPLE;
const OTHER_BRANDS = /carmacars|cleanguys|adrunners|tokenrocket|piggybank|boook|almash/i;
const R1 = ["account_sign_in_link", "account_security_notice", "customer_account_created", "customer_continue_order", "staff_site_alert", "staff_site_recovered", "staff_job_failed", "customer_request_received",
  "staff_quote_request_new", "staff_request_waiting", "customer_payment_receipt", "customer_payment_failed", "customer_order_price_changed", "customer_quote_changed", "customer_order_confirmed", "staff_order_paid", "staff_payment_failed", "customer_game_code",
  "customer_order_in_production", "customer_order_shipped", "customer_order_delivered", "customer_order_cancelled", "customer_order_refunded"];

describe("email catalogue", () => {
  test("holds every R1 email", () => { for (const c of R1) expect(TEMPLATE_CODES).toContain(c); });
  test.each(TEMPLATE_CODES)("%s renders in the Zillions theme only", (code) => {
    const t = TEMPLATES[code]!;
    const r = layout(t.build(sampleFor(code), { origin: sender.origin }), sender, t.category === "marketing" ? "https://zillions.example.test/unsubscribe?t=x" : null);
    expect(r.subject.length).toBeGreaterThan(5);
    expect(r.subject.length).toBeLessThanOrEqual(78);
    expect(r.html).toContain(BRAND.red);
    expect(r.html).toContain(BRAND.logoPath);
    expect(r.html).toContain('alt="Zillions"');
    expect(r.html + r.text).not.toMatch(OTHER_BRANDS);
    expect(privateName(r.html + r.text + r.subject)).toBeNull();   // no owner name in any email (REQ-007)
    expect(r.html + r.text + r.subject).not.toMatch(/[\u2013\u2014]/);
    expect(r.html + r.text).not.toMatch(/undefined|null|\[object/);
    if (t.category === "marketing") expect(r.html).toContain("/unsubscribe?t=x"); else expect(r.html).not.toMatch(/unsubscribe/i);   // transactional and staff mail carries no unsubscribe link
    expect(r.text.length).toBeGreaterThan(40);
    expect(r.html + r.text).not.toMatch(/\b(vehicle|rental|renter|trip)s?\b/i);
  });
  test.each(TEMPLATE_CODES)("%s has no gap where a value belongs, and names no city or place of work", (code) => {
    const c = TEMPLATES[code]!.build(sampleFor(code), { origin: sender.origin });
    const words = [c.subject, c.preheader, ...c.blocks.flatMap((b) => [b.text ?? "", ...(b.items ?? [])])];
    for (const w of words) expect(w).not.toMatch(/ [.,:;)]|\(\s*\)|\( |""| {2}|^[.,]/);
    for (const b of c.blocks) {
      if (b.kind !== "table" && b.kind !== "steps" && b.kind !== "list" && b.kind !== "products") expect(b.text, `${code} ${b.kind}`).toBeTruthy();
      if (b.kind === "products") { expect(b.products!.length, code).toBeGreaterThan(0); for (const i of b.products!) { expect(i.title && i.detail, code).toBeTruthy(); expect(i.href).toMatch(/^https:/); } }
      if (b.kind === "steps" || b.kind === "list") expect(b.items!.length).toBeGreaterThan(0);
      for (const [k, v] of b.rows ?? []) { expect(k, code).toBeTruthy(); expect(v, `${code}: ${k}`).toBeTruthy(); }
      if (b.href) expect(b.href, code).toMatch(/^https:\/\/[^ ]+[^/=]$/);
      expect(b.text ?? "", `${code}: a link belongs in a button`).not.toMatch(/https:\/\/\S{60}/);
    }
    if (code.startsWith("customer_")) expect(layout(c, sender).text).not.toMatch(/toronto(?!, ON)|production house|production floor|our shop|in-house|print shop/i);
  });
  test("a long value wraps on a phone", () => {
    const r = layout({ subject: "Long", preheader: "", blocks: [{ kind: "table", rows: [["Your link", `https://zillions.example.test/r/${"x".repeat(60)}`]] }] }, sender);
    expect(r.html).toMatch(/overflow-wrap:anywhere[^>]*>https:/);
  });
  test("values are escaped", () => {
    const r = layout(TEMPLATES.customer_request_received!.build({ ...vars, first_name: "<script>x</script>" }, { origin: sender.origin }), sender);
    expect(r.html).not.toContain("<script>x");
  });
  test("an unpaid e-Transfer order says how much, where to and which message to write", () => {
    for (const code of ["customer_etransfer_steps", "customer_etransfer_reminder"]) {
      const r = layout(TEMPLATES[code]!.build(vars, { origin: sender.origin }), sender);
      for (const x of [vars.amount, vars.etransfer_email, vars.order_number, `/order/${vars.order_token}`]) expect(r.html + r.text, code).toContain(x);
    }
  });
  test("no email says card about money that came by e-Transfer", () => {
    for (const code of ["customer_claim_refund", "customer_order_refunded"]) {
      const r = layout(TEMPLATES[code]!.build({ ...vars, was_paid: true }, { origin: sender.origin }), sender);
      expect(r.html + r.text, code).not.toMatch(/your card/i);
    }
  });
  test("a marketing layout carries the unsubscribe link", () => {
    expect(layout({ subject: "News from Zillions", preheader: "", blocks: [] }, sender, "https://zillions.example.test/unsubscribe?t=x").html).toContain("Unsubscribe from Zillions news");
  });
  test("a holiday greeting names a gift only when there is one, and none on a day of remembrance", () => {
    const words = (o: Record<string, unknown>) => layout(TEMPLATES.holiday_greeting!.build({ ...sampleFor("holiday_greeting"), ...o }, { origin: sender.origin }), sender, "https://zillions.example.test/unsubscribe?t=x").text;
    expect(words({})).toMatch(/5% off, up to \$50.*THANKSGIVINGGIFT27.*100 points/s);
    expect(words({ offer: {}, points: 0 })).not.toMatch(/off|points|code/i);
    expect(words({ solemn: true })).not.toMatch(/% off|points|GIFT|Visit/);
  });
  test("every template the database queues exists", () => {
    const sql = readdirSyncSql();
    const queued = new Set([...sql.matchAll(/email_(?:enqueue|staff)\('([a-z_]+)'/g)].map((m) => m[1]!));
    for (const code of queued) expect(TEMPLATE_CODES, code).toContain(code);
  });
});
function readdirSyncSql(): string {
  const dir = new URL("../../db/migrations/", import.meta.url);
  return readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
}

describe("emails that are due together arrive as one (REQ-136)", () => {
  const due = (code: string) => ({ to: "sam@example.test", attempts: 0, category: TEMPLATES[code]!.category, ...together(code, layout(TEMPLATES[code]!.build(sampleFor(code), { origin: sender.origin }), sender)) });
  test("one header, one footer and both parts; sign-in, receipts and a supplier's order go alone", () => {
    const sent = joinDue(["customer_request_received", "customer_quote_ready", "account_sign_in_link", "customer_payment_receipt", ...GO_ALONE].map(due));
    expect(sent.map((x) => x.of.length)).toEqual([2, 1, 1, ...GO_ALONE.map(() => 1)]);
    expect(sent[0]!.row.html.split(BRAND.logoPath)).toHaveLength(2);
    expect(sent[0]!.row.html.split("</h1>")).toHaveLength(3);
  });
});
