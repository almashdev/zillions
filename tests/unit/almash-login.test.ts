import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { MemoryJtiStore } from "@almash/kit/sso";
import { FakeHub } from "@almash/kit/src/sso/fake-hub.ts";

// REQ-038 (almash REQ-114): the shared Almash login on the Zillions site, against the kit's fake hub.
const st = vi.hoisted(() => ({ rate: true, answer: { ok: true } as Record<string, unknown>, calls: [] as unknown[][], jti: null as null | { remember(j: string, e: Date): Promise<boolean> } }));
vi.mock("@/server/db", () => ({
  call: async (fn: string, ...a: unknown[]) => { st.calls.push([fn, ...a]); if (fn === "almash_signin") return st.answer; throw new Error(`not faked: ${fn}`); },
  cached: (_k: string, _t: number, load: () => unknown) => load()
}));
vi.mock("@/server/sso", () => ({ jtiStore: { remember: (j: string, e: Date) => st.jti!.remember(j, e) } }));
vi.mock("@/server/session", () => ({ CUSTOMER_COOKIE: "zil_customer", newToken: () => "raw-token", sha256: (s: string) => `hash(${s})`, allowed: async () => st.rate }));
vi.mock("@/server/http", () => ({ tooMany: () => new Response("slow down", { status: 429 }) }));

const customer = { id: "c1", email: "Ann@Example.test" };
const staff = { id: "s", email: "s@example.test", name: "S", role: "admin", aal: "aal2" } as never;
let hub: FakeHub, server: Awaited<ReturnType<FakeHub["listen"]>>, off: typeof server;
type Mod = { start: typeof import("../../src/app/account/almash/start/route"); cb: typeof import("../../src/app/account/almash/callback/route"); lib: typeof import("../../src/server/almash-login") };
let m: Mod;
const site = "https://zillions.example.test";
const load = async (url: string | undefined): Promise<Mod> => {
  vi.resetModules();
  Object.assign(process.env, { SITE_ORIGIN: site, ROOT_DOMAIN: "zillions.example.test", HUB_PUBLIC_URL: url ?? "", HUB_ISSUER: hub.issuer, HUB_CALL_KEY_ID: "zillions-to-hub-test", HUB_CALL_SECRET: "s".repeat(43) });
  if (url) process.env.HUB_INTERNAL_URL = url; else delete process.env.HUB_INTERNAL_URL;
  return { start: await import("../../src/app/account/almash/start/route"), cb: await import("../../src/app/account/almash/callback/route"), lib: await import("../../src/server/almash-login") };
};
const req = (path: string, cookie = "", host = "zillions.example.test") => new Request(site + path, { headers: { host, "x-forwarded-host": host, ...(cookie ? { cookie } : {}) } });
/** From the button to the hub and back: the callback request a browser would send. */
async function go(next = "", mod = m) {
  const s = await mod.start.GET(req(`/account/almash/start${next}`));
  const cookie = s.headers.getSetCookie()[0]!.split(";")[0]!;
  const back = new URL((await fetch(s.headers.get("location")!, { redirect: "manual" })).headers.get("location")!);
  return { cookie, path: back.pathname + back.search };
}
const session = (r: Response) => r.headers.getSetCookie().find((c) => c.startsWith("zil_customer="));

beforeAll(async () => {
  hub = await FakeHub.create("hub-unit-1", "https://hub.example.test");
  const o = { staff, redirects: {}, customer, customerRedirects: { zillions: `${site}/account/almash/callback` } };
  server = await hub.listen(o); off = await hub.listen({ ...o, customerRefusal: "switched_off" });
  m = await load(server.url);
});
afterAll(async () => { await server.close(); await off.close(); });
beforeEach(() => { st.rate = true; st.answer = { ok: true }; st.calls = []; st.jti = new MemoryJtiStore(); });

describe("signing in with an Almash account", () => {
  test("a proven address opens a session, and only the hash of its token reaches the database", async () => {
    const { cookie, path } = await go("?next=/account/designs");
    const r = await m.cb.GET(req(path, cookie));
    expect(r.headers.get("location")).toBe("/account/designs");
    expect(session(r)).toMatch(/^zil_customer=raw-token; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax/);
    expect(st.calls).toEqual([["almash_signin", "ann@example.test", "hash(raw-token)"]]);
  });
  test("it never leads off the site, and goes to the orders when no page was asked for", async () => {
    for (const n of ["", "?next=https://evil.example", "?next=//evil.example", "?next=/%5Cevil.example", "?next=javascript:alert(1)"]) {
      const { cookie, path } = await go(n);
      expect((await m.cb.GET(req(path, cookie))).headers.get("location"), n).toBe("/account/orders");
    }
  });
  test("an answer works once, only in the browser that asked, and only with its own state", async () => {
    const a = await go(), b = await go();
    const none = await m.cb.GET(req(a.path)), other = await m.cb.GET(req(a.path, b.cookie));
    for (const r of [none, other]) { expect(r.headers.get("location")).toBe("/account/login?almash=expired"); expect(session(r)).toBeUndefined(); }
    expect(st.calls).toHaveLength(0);
    expect(session(await m.cb.GET(req(a.path, a.cookie)))).toBeTruthy();
    const again = await m.cb.GET(req(a.path, a.cookie));
    expect(again.headers.get("location")).toBe("/account/login?almash=expired"); expect(session(again)).toBeUndefined();
  });
  test("a replayed proof is refused by its id, and a proof for another sign-in or brand by its content", async () => {
    st.jti = { remember: async () => false };
    let t = await go();
    expect((await m.cb.GET(req(t.path, t.cookie))).headers.get("location")).toBe("/account/login?almash=expired");
    st.jti = new MemoryJtiStore();
    for (const overrides of [{ nonce: "another" }, { aud: "ajar" }, { email_verified: false }, { exp: 1 }]) {
      const real = hub.customerAssertion.bind(hub);
      const spy = vi.spyOn(hub, "customerAssertion").mockImplementation((o) => real({ ...o, overrides }));
      t = await go();
      expect((await m.cb.GET(req(t.path, t.cookie))).headers.get("location"), JSON.stringify(overrides)).toBe("/account/login?almash=expired");
      spy.mockRestore();
    }
    expect(st.calls).toHaveLength(0);
  });
  test("what the database refuses is said in words and opens nothing", async () => {
    for (const [reason, words] of [["own_way_in", /Print shops: use the email link/], ["closed", /closed/], ["no_account", /no account/]] as const) {
      st.answer = { ok: false, reason };
      const t = await go("?next=/account/designs"), r = await m.cb.GET(req(t.path, t.cookie));
      expect(r.headers.get("location")).toBe(`/account/login?almash=${reason}`);
      expect(session(r)).toBeUndefined();
      expect(m.lib.almashNotice(reason)).toMatch(words);
    }
    expect(m.lib.almashNotice("<b>hi</b>")).toBeNull();
  });
  test("a print shop's store never offers it, and too many tries are stopped", async () => {
    expect((await m.start.GET(req("/account/almash/start", "", "acme.zillions.example.test"))).status).toBe(404);
    expect((await m.cb.GET(req("/account/almash/callback?code=x", "", "shop.example.test"))).status).toBe(404);
    st.rate = false;
    expect((await m.start.GET(req("/account/almash/start"))).status).toBe(429);
    expect((await m.cb.GET(req("/account/almash/callback"))).status).toBe(429);
  });
});

describe("the button follows the hub's switch", () => {
  test("on, switched off, no answer, no key", async () => {
    expect(await m.lib.almashLoginOn()).toBe(true);
    const o = await load(off.url);
    expect(await o.lib.almashLoginOn()).toBe(false);
    const t = await go("", o);
    expect((await o.cb.GET(req(t.path, t.cookie))).headers.get("location")).toBe("/account/login?almash=switched_off");
    expect(await (await load("http://127.0.0.1:9")).lib.almashLoginOn()).toBe(false);
    expect(await (await load(undefined)).lib.almashLoginOn()).toBe(false);
  });
});
