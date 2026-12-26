import { afterEach, beforeEach, expect, test, vi } from "vitest";

// REQ-048: nothing goes out without the mailing address, and a marketing email leaves by day and waits at night.
const calls: Array<[string, ...unknown[]]> = [], answers: Record<string, unknown> = {};
// the cached setting still has the old address; the database has the new one
const EMAIL = { from_name: "Zillions", from_address: "orders@example.test", reply_to: "hello@example.test", daily_cap: 500, footer_address: "Zillions, 1 Test St, Toronto, ON M5V 2T6" };
vi.mock("@/server/db", () => ({ call: async (fn: string, ...a: unknown[]) => { calls.push([fn, ...a]); return answers[fn] ?? null; } }));
vi.mock("@/server/settings", () => ({ setting: async (k: string) => (k === "email" ? { ...EMAIL, footer_address: "Zillions, Toronto" } : { origin: "https://zillions.example.test", support_email: "hello@example.test" }) }));
const names = () => calls.map((c) => c[0]);

beforeEach(() => { calls.length = 0; for (const k of Object.keys(answers)) delete answers[k]; vi.stubEnv("EMAIL_FAKE", "1"); vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

test("no room (no mailing address): nobody is greeted, and what was held back is still closed", async () => {
  answers.greeting_room = 0;
  await (await import("@/server/email")).sendGreetings();
  expect(names()).toEqual(["greeting_start", "greeting_room"]);
});
test("a greeting is queued with the address of this moment and the one-click unsubscribe", async () => {
  Object.assign(answers, { setting: EMAIL, greeting_room: 25, unsubscribe_token: "f".repeat(48), greeting_queue: true,
    greeting_next: [{ run_id: "r1", email: "ann@example.test", name: "Ann", holiday: "Thanksgiving", greeting: "Happy Thanksgiving", message: "we are thankful for you.", solemn: false, points: 100, offer: {} }] });
  expect(await (await import("@/server/email")).sendGreetings()).toEqual({ queued: 1, failed: 0 });
  const [, run, to, subject, html, text, unsubscribe] = calls.find((c) => c[0] === "greeting_queue")!;
  expect([run, to, subject, unsubscribe]).toEqual(["r1", "ann@example.test", "Happy Thanksgiving", expect.stringMatching(/\/unsubscribe\?t=f{48}$/)]);
  for (const body of [html, text]) { expect(body).toContain("M5V 2T6"); expect(body).toContain("/unsubscribe?t="); }
});
test("a marketing email leaves at 10 in the morning and waits at 10 at night", async () => {
  const { sendOutbox } = await import("@/server/email");
  answers.outbox_due = { rows: [{ id: "m1", to: "ann@example.test", subject: "s", html: "h", text: "t", category: "marketing", attempts: 0, unsubscribeUrl: "https://zillions.example.test/unsubscribe?t=x" }], suppressed: [], ses_today: 0 };
  vi.setSystemTime(new Date("2027-01-01T22:00:00-05:00")); expect(await sendOutbox()).toBe(0);
  vi.setSystemTime(new Date("2027-01-01T10:00:00-05:00")); expect(await sendOutbox()).toBe(1);
});
