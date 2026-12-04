import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { BRAND, layout, type Sender } from "../../emails/theme";
import { TEMPLATES, TEMPLATE_CODES } from "../../emails/templates";
import { privateName } from "@almash/kit/seo";

const sender: Sender = { origin: "https://zillions.example.test", fromName: "Zillions", fromAddress: "orders@zillions.example.test", replyTo: "hello@zillions.example.test", footerAddress: "Zillions, Toronto, Ontario, Canada", supportEmail: "hello@zillions.example.test" };
const vars = { first_name: "Sam", order_number: "Z-10001", order_token: "a".repeat(48), total: "$480.25", subtotal: "$400.00", shipping: "$25.00", tax: "$55.25", discount: "$10.00", ship_to: "Toronto, ON",
  expected_from: "November 20", expected_to: "November 27, 2026", items: [{ name: "Essential T-Shirt", detail: "24 x Black, screen print", total: "$400.00" }], link: "https://zillions.example.test/account/verify?t=x",
  lead_id: "00000000-0000-0000-0000-000000000001", kind: "quote", summary: "50 x hoodie, embroidery", estimate: "$1,000.00 to $1,350.00", hours: 24, code: "ZABC1234", prize: "10% off your order", expires: "November 20, 2026",
  problem: "Emails failed to send in the last hour.", since: "November 13, 09:00", job: "outbox", error: "Error", reason: "The card was declined.", when: "November 13, 2026 at 09:00", tracking: "1Z999AA10123456784", refunded: "$480.25" };
const OTHER_BRANDS = /carmacars|cleanguys|adrunners|tokenrocket|piggybank|boook|almash/i;
const R1 = ["account_sign_in_link", "account_security_notice", "customer_account_created", "customer_continue_order", "staff_site_alert", "staff_site_recovered", "staff_job_failed", "customer_request_received",
  "staff_quote_request_new", "staff_request_waiting", "customer_payment_receipt", "customer_payment_failed", "customer_order_confirmed", "staff_order_paid", "staff_payment_failed", "customer_game_code",
  "customer_order_in_production", "customer_order_shipped", "customer_order_delivered", "customer_order_cancelled", "customer_order_refunded"];

describe("email catalogue", () => {
  test("holds every R1 email", () => { for (const c of R1) expect(TEMPLATE_CODES).toContain(c); });
  test.each(TEMPLATE_CODES)("%s renders in the Zillions theme only", (code) => {
    const t = TEMPLATES[code]!;
    const r = layout(t.build(vars, { origin: sender.origin }), sender, t.category === "marketing" ? "https://zillions.example.test/unsubscribe?t=x" : null);
    expect(r.subject.length).toBeGreaterThan(5);
    expect(r.subject.length).toBeLessThanOrEqual(78);
    expect(r.html).toContain(BRAND.red);
    expect(r.html).toContain(BRAND.logoPath);
    expect(r.html).toContain('alt="Zillions"');
    expect(r.html + r.text).not.toMatch(OTHER_BRANDS);
    expect(privateName(r.html + r.text + r.subject)).toBeNull();   // no owner name in any email (REQ-007)
    expect(r.html + r.text + r.subject).not.toMatch(/[\u2013\u2014]/);
    expect(r.html + r.text).not.toMatch(/undefined|null|\[object/);
    expect(r.html).not.toMatch(/unsubscribe/i);          // transactional and staff mail carries no unsubscribe link
    expect(r.text.length).toBeGreaterThan(40);
    expect(r.html + r.text).not.toMatch(/\b(vehicle|rental|renter|trip)s?\b/i);
  });
  test("values are escaped", () => {
    const r = layout(TEMPLATES.customer_request_received!.build({ ...vars, first_name: "<script>x</script>" }, { origin: sender.origin }), sender);
    expect(r.html).not.toContain("<script>x");
  });
  test("a marketing layout carries the unsubscribe link", () => {
    expect(layout({ subject: "News from Zillions", preheader: "", blocks: [] }, sender, "https://zillions.example.test/unsubscribe?t=x").html).toContain("Unsubscribe from Zillions news");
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
