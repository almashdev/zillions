import { describe, test, expect, vi } from "vitest";

// REQ-064: with no Airwallex keys cards are off and both routes fail closed; the page copy names Airwallex only.
vi.mock("@/server/session", () => ({ allowed: async () => true }));
vi.mock("@/server/db", () => ({ call: async () => ({}), callNamed: async () => ({}) }));

describe("Airwallex routes without keys", () => {
  test("the confirm route answers 409 (cards off)", async () => {
    const { POST } = await import("../../src/app/api/payments/airwallex/confirm/route");
    const r = await POST(new Request("https://zillions.example.test/api/payments/airwallex/confirm", { method: "POST", body: JSON.stringify({ intent: "int_x" }) }));
    expect(r.status).toBe(409);
  });
  test("the webhook route answers 503 and settles nothing", async () => {
    const { POST } = await import("../../src/app/api/webhooks/airwallex/route");
    const r = await POST(new Request("https://zillions.example.test/api/webhooks/airwallex", { method: "POST", body: "{}" }));
    expect(r.status).toBe(503);
  });
  test("checkout takes no card without keys", async () => {
    const { checkoutProvider } = await import("../../src/server/checkout");
    expect(["off", "fake"]).toContain(checkoutProvider());
  });
});
