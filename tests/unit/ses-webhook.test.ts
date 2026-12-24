import { beforeEach, expect, test, vi } from "vitest";

// A recorded genuine bounce notice cannot be sent again later, and a subscription is confirmed at Amazon only.
const s = vi.hoisted(() => ({ message: {} as Record<string, unknown>, calls: [] as unknown[][] }));
vi.mock("@almash/kit/email", async (orig) => ({ ...(await orig<object>()), verifySns: async () => ({ ok: true, message: s.message }) }));
vi.mock("@/server/env", () => ({ env: { snsTopicArn: "arn:aws:sns:ca-central-1:1:t" } }));
vi.mock("@/server/db", () => ({ call: async (...a: unknown[]) => { s.calls.push(a); } }));
const bounce = JSON.stringify({ eventType: "Bounce", mail: { messageId: "m" }, bounce: { bounceType: "Permanent", bouncedRecipients: [{ emailAddress: "gone@example.test" }] } });
const send = async (message: Record<string, unknown>) => { s.message = message; const { POST } = await import("../../src/app/api/webhooks/ses/route"); return (await POST(new Request("https://zillions.example.test/api/webhooks/ses", { method: "POST", body: "{}" }))).status; };
beforeEach(() => { s.calls.length = 0; });

test("a fresh notice suppresses the address, an old one or one with no time is refused", async () => {
  expect(await send({ Type: "Notification", Timestamp: new Date().toISOString(), Message: bounce })).toBe(200);
  expect(s.calls).toEqual([["email_suppress", "gone@example.test", "bounce"]]);
  s.calls.length = 0;
  expect(await send({ Type: "Notification", Timestamp: new Date(Date.now() - 2 * 3_600_000).toISOString(), Message: bounce })).toBe(400);
  expect(await send({ Type: "Notification", Message: bounce })).toBe(400);
  expect(s.calls).toEqual([]);
});
test("a subscription is confirmed at Amazon's address and nowhere else", async () => {
  const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
  await send({ Type: "SubscriptionConfirmation", Timestamp: new Date().toISOString(), SubscribeURL: "http://169.254.169.254/latest" });
  expect(f).not.toHaveBeenCalled();
  await send({ Type: "SubscriptionConfirmation", Timestamp: new Date().toISOString(), SubscribeURL: "https://sns.ca-central-1.amazonaws.com/?Action=ConfirmSubscription" });
  expect(f).toHaveBeenCalledTimes(1);
  f.mockRestore();
});
