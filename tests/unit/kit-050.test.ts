import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test, vi } from "vitest";

// REQ-112 (kit 0.50.0): what a waiting chat may answer, what the phone app's error report becomes, and the fee check's public log line.
const call = vi.fn(async (name?: string): Promise<unknown> => (name === "site_knowledge" ? [] : {}));
vi.mock("@/server/db", () => ({ call, cached: async (_key: string, _ms: number, load: () => Promise<unknown>) => load() }));
vi.mock("@/server/session", () => ({ allowed: async () => true }));

describe("kit 0.50", () => {
  test("a waiting chat answers a known question and leaves the visitor's own case to a person", async () => {
    const { visitorDeps } = await import("@/server/chat");
    const { zillionsChat } = await import("@/features/chat/brand");
    const st = { history: [] } as unknown as Parameters<NonNullable<typeof visitorDeps.known>>[0];
    const asked = { "Is there a minimum?": /single piece/, "what method should I pick": /Screen printing suits/, "How long does it take?": /business days/, "how much is shipping to Calgary?": /flat per order/,
      "do I get a proof?": /digital proof/, "what file type do you need": /Vector files/, "can i cancel?": /until you approve/, "do you do rush?": /adds 20% to the decoration/ };
    expect(zillionsChat.faqs).toHaveLength(8);   // every entry of the list is a question the FAQ still has
    for (const [q, a] of Object.entries(asked)) expect((await visitorDeps.known!(st, q))?.reply, q).toMatch(a);
    // the visitor's own case is a person's
    expect(await visitorDeps.known!(st, "Can you cancel my order?")).toBeNull();
    expect(await visitorDeps.known!(st, "Why was I charged twice?")).toBeNull();
  });
  test("an error of the phone app reaches the error list, with its long stack left out", async () => {
    const { POST } = await import("../../src/app/api/client-error/route");
    const body = JSON.stringify({ k: "client_error", kind: "client_error", message: "App 1.0.0 ios: x is not a function", path: "/app/account/orders", stack: "s".repeat(4000) });
    const r = await POST(new Request("https://zillions.example.test/api/client-error", { method: "POST", headers: { "content-length": String(body.length) }, body }));
    expect(r.status).toBe(204);
    expect(call).toHaveBeenCalledWith("site_error_log", { kind: "crash", path: "/app/account/orders", message: "App 1.0.0 ios: x is not a function" });
  });
  test("the fee check prints counts, never an order reference", () => {
    const dir = mkdtempSync(join(tmpdir(), "fee-"));
    const line = "2026-11: 4 orders checked, every fee matches its rule; 2026-12: 21 orders checked, 2 to check (tax Z-10010, shop_payout J-10013)";
    writeFileSync(join(dir, "curl"), `#!/bin/sh\necho '${JSON.stringify({ ok: true, line })}'\n`, { mode: 0o755 });
    const r = spawnSync("bash", ["scripts/deploy/fee-audit.sh"], { encoding: "utf8", env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, TICK_SECRET: "x", PUBLIC_HOST: "zillions.example.test" } });
    expect(r.stdout.trim()).toBe("::warning title=Fee check::2026-11: 4 orders checked, every fee matches its rule; 2026-12: 21 orders checked, 2 to check");
  });
});
