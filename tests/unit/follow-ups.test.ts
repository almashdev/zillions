import { beforeEach, expect, test, vi } from "vitest";
vi.mock("server-only", () => ({}));
const answers: Record<string, unknown> = {};
vi.mock("@/server/db", () => ({ call: async (fn: string) => answers[fn] ?? null }));
vi.mock("@/server/settings", () => ({ setting: async (k: string) => (k === "email" ? { reply_to: "hello@example.test", from_name: "Zillions", from_address: "orders@example.test", footer_address: "Zillions, Toronto", daily_cap: 500 } : { origin: "https://zillions.example.test", support_email: "hello@example.test" }) }));
import { layout } from "../../emails/theme";
import { TEMPLATES } from "../../emails/templates";
import { SAMPLE_SENDER, SAMPLE_STORE, sampleFor } from "../../emails/sample";

beforeEach(() => { vi.stubEnv("EMAIL_FAKE", "1"); });
const row = (id: string, template: string) => ({ id, to: `${id}@example.test`, subject: "s", html: "h", text: "t", category: "transactional", attempts: 0, template });

test("an acknowledgement says in its header that no person wrote it, another email does not (REQ-150)", async () => {
  const { fakeMail, sendOutbox } = await import("@/server/email");
  answers.outbox_due = { rows: [row("ack", "customer_message_received"), row("other", "customer_message")], suppressed: [], unsubscribed: [], ses_today: 0 };
  expect(await sendOutbox()).toBe(2);
  const of = (to: string) => fakeMail.sent.find((m) => m.to === `${to}@example.test`)!;
  expect(of("ack").headers?.["Auto-Submitted"]).toBe("auto-replied");
  expect(of("ack").from).toBe("Zillions <orders@example.test>");
  expect(of("other").headers?.["Auto-Submitted"]).toBeUndefined();
});
test("an email staff write to the customer of a print shop's store never names us (REQ-150)", () => {
  const r = layout(TEMPLATES.customer_message!.build({ ...sampleFor("customer_message"), about: "order Z-10001", message: "Your shirts are on the press.\n\nFlo" }, { origin: SAMPLE_STORE.origin }), SAMPLE_SENDER, null, SAMPLE_STORE, `${SAMPLE_STORE.origin}/notifications/x`);
  expect(r.subject + r.text + r.html.replace(/https?:[^"]*/g, "")).not.toMatch(/zillions/i);
});
test("decline says nothing about a charge, and an unpaid order says how to cancel (REQ-150)", () => {
  const text = (code: string, v: object = {}) => layout(TEMPLATES[code]!.build({ ...sampleFor(code), ...v }, { origin: SAMPLE_SENDER.origin }), SAMPLE_SENDER).text;
  expect(text("customer_request_declined")).not.toMatch(/charged/i);
  expect(text("customer_payment_due")).toContain("You can cancel on the same page.");
  expect(text("customer_payment_due", { cancel: null })).not.toMatch(/cancel/i);
});
