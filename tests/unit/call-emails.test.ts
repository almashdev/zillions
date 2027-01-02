import { beforeEach, expect, test, vi } from "vitest";

// The way out of two kinds of email: a call carries its calendar file to that one person only (0237), and an email to a print shop we
// would like to work with asks its own rule (0236), not the consent to news.
const calls: Array<[string, ...unknown[]]> = [], answers: Record<string, unknown> = {};
const EMAIL = { from_name: "Zillions", from_address: "orders@example.test", reply_to: "hello@example.test", daily_cap: 500, footer_address: "Zillions, 1 Test St, Toronto, ON M5V 2T6" };
vi.mock("@/server/db", () => ({ call: async (fn: string, ...a: unknown[]) => { calls.push([fn, ...a]); return answers[fn] ?? null; } }));
vi.mock("@/server/settings", () => ({ setting: async (k: string) => (k === "email" ? EMAIL : { origin: "https://zillions.example.test", support_email: "hello@example.test" }) }));
beforeEach(() => { calls.length = 0; for (const k of Object.keys(answers)) delete answers[k]; vi.stubEnv("EMAIL_FAKE", "1"); });

test("only the email of the call has the file, with its person as the guest", async () => {
  const { sendOutbox, fakeMail } = await import("@/server/email");
  const row = { subject: "s", html: "h", text: "t", category: "transactional", attempts: 0 };
  answers.outbox_due = { rows: [{ ...row, id: "1", to: "sam@example.test", calendar: { uid: "call-1@zillions.ink", sequence: 1, method: "REQUEST", start: "2027-01-12T15:30:00Z", end: "2027-01-12T16:00:00Z", title: "Call with Alex", about: "Your quote" } }, { ...row, id: "2", to: "ann@example.test" }], suppressed: [], unsubscribed: [], ses_today: 0 };
  expect(await sendOutbox()).toBe(2);
  const sent = (to: string) => fakeMail.sent.find((m) => m.to === to)!;
  expect(sent("ann@example.test").attachments ?? []).toEqual([]);
  const [file] = sent("sam@example.test").attachments!, text = Buffer.from(file!.content, "base64").toString().replace(/\r\n /g, "");
  expect(file!.content_type).toContain("method=REQUEST"); expect(text).toContain("mailto:sam@example.test"); expect(text).toContain("ORGANIZER;CN=Zillions:mailto:orders@example.test");
});
test("an email to a print shop goes out only when its own rule says yes, with the stop link and the full address", async () => {
  const { renderEmailJobs } = await import("@/server/email"), job = { id: "j", template: "shop_recruit", to: "ink@example.test", category: "marketing", vars: { subject: "Print jobs for Ink", message: "Hi,\n\nWould you print for us?", shop_name: "Ink" } };
  Object.assign(answers, { email_jobs_take: [job], prospect_may: false, may_market_email: true, unsubscribe_token: "f".repeat(48) });
  await renderEmailJobs();
  expect(calls.find((c) => c[0] === "email_job_done")!.at(-1)).toBe("no marketing consent");
  calls.length = 0; answers.prospect_may = true; answers.may_market_email = false;
  await renderEmailJobs();
  const done = calls.find((c) => c[0] === "email_job_done")!;
  expect(done[2]).toBe("Print jobs for Ink"); expect(done[3]).toContain("/unsubscribe?t="); expect(done[3]).toContain("1 Test St, Toronto, ON M5V 2T6"); expect(done[6]).toBeNull();
  expect(calls.some((c) => c[0] === "notify_link_token")).toBe(false);
});
test("a colleague who loses a call reads who took it, not that it is cancelled", async () => {
  const { TEMPLATES } = await import("../../emails/templates");
  const v = { who: "Lee", when: "Monday at 2:00 PM Toronto time", topic: "Your hoodies", by: "taken", taker: "Ada", meeting_id: "m" }, m = JSON.stringify(TEMPLATES.staff_meeting_cancelled!.build(v, { origin: "https://zillions.example.test" } as never));
  expect(m).toContain("Call taken over: Lee"); expect(m).toContain("Ada took over the call with Lee"); expect(m).not.toContain("is cancelled");
});
