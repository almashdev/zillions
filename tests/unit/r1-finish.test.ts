import { describe, test, expect } from "vitest";
import { edgeCache } from "@/lib/edge-cache";
import { hashPassword, verifyPassword } from "@/lib/break-glass";
import { FakeIndexNow, indexNowBody, validKey } from "@/integrations/indexnow";
import { FakeTextGateway, hubGateway, textPayload, TEXT_PATH, type TextJob } from "@/integrations/hub-text";
import { gscConfig, syncSearchConsole } from "@/integrations/gsc";
import { coinFlip, dieFace, GAME_KINDS, GAME_TITLE } from "@/features/games/rules";
import { guidesFor } from "@/server/guides";

describe("edge cache", () => {
  test("public pages for visitors with no session may be kept, with a last-good copy", () => {
    expect(edgeCache("GET", "/", null)).toMatch(/^public, max-age=300, stale-while-revalidate=86400, stale-if-error=604800$/);
    expect(edgeCache("GET", "/product/classic-tee", "zil-theme=dark")).toMatch(/max-age=60,/);
    expect(edgeCache("HEAD", "/blog/a-post", "")).not.toBeNull();
  });
  test("private trees, writes and signed-in people are never kept", () => {
    for (const p of ["/api/health", "/internal/v1/health", "/sso/start", "/staff", "/staff/orders", "/admin/settings", "/account/orders", "/cart", "/checkout", "/order/abc", "/files/x", "/unsubscribe", "/indexnow.txt", "/og"]) expect(edgeCache("GET", p, null), p).toBeNull();
    expect(edgeCache("POST", "/", null)).toBeNull();
    for (const c of ["zil_session=abc", "a=1; __Host-zil_session=abc", "zil_staff=abc", "__Host-zillions_staff=abc"]) expect(edgeCache("GET", "/", c), c).toBeNull();
  });
});

describe("break-glass password", () => {
  test("a hash checks its own password and no other", () => {
    const h = hashPassword("correct horse battery staple");
    expect(h).toMatch(/^scrypt\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(verifyPassword("correct horse battery staple", h)).toBe(true);
    expect(verifyPassword("correct horse battery stapl", h)).toBe(false);
    expect(hashPassword("correct horse battery staple")).not.toBe(h);
  });
  test("a short password is refused and an empty record never signs in", () => {
    expect(() => hashPassword("too short")).toThrow(/at least 16/);
    for (const stored of [null, undefined, "", "plain", "scrypt$x$y"]) expect(verifyPassword("anything at all here", stored)).toBe(false);
  });
});

describe("IndexNow", () => {
  test("the body names the host, the key file and full addresses", () => {
    const b = indexNowBody("https://zillions.example.test/", "aaaabbbbcccc", ["/", "/blog/a", "not-a-path"]);
    expect(b).toEqual({ host: "zillions.example.test", key: "aaaabbbbcccc", keyLocation: "https://zillions.example.test/indexnow.txt", urlList: ["https://zillions.example.test/", "https://zillions.example.test/blog/a"] });
  });
  test("only a well formed key is used", () => {
    expect(validKey("aaaabbbbcccc")).toBe(true);
    for (const k of [undefined, "", "short", "has space 12345", "x".repeat(200)]) expect(validKey(k)).toBe(false);
  });
  test("the fake records the batch", async () => { const f = new FakeIndexNow(); expect((await f.submit(["/a"])).ok).toBe(true); expect(f.batches).toEqual([["/a"]]); });
});

describe("texts through the hub", () => {
  const job: TextJob = { id: "t-1", to: "+14165550142", body: "Your quote is ready.", kind: "transactional", signer: "Sam", from_number_id: "shared" };
  test("the text is signed with the first name, carries no business name and uses the outbox id as the idempotency key", () => {
    const p = textPayload(job);
    expect(p).toEqual({ from_number_id: "shared", to: "+14165550142", body: "Your quote is ready.\n- Sam", idempotency_key: "t-1" });
    expect(p.body).not.toMatch(/zillions/i);
  });
  test("the hub's answer decides: sent, held, refused, or try again", async () => {
    const paths: string[] = [];
    expect(await hubGateway(async (path) => { paths.push(path); return { id: "m-9" }; }).send(job)).toEqual({ state: "sent", hubId: "m-9" });
    expect(paths).toEqual([TEXT_PATH]);
    expect(await hubGateway(async () => ({ held: "quiet_hours" })).send(job)).toEqual({ state: "held", error: "quiet_hours" });
    expect((await hubGateway(async () => { throw new Error("hub 403"); }).send(job)).state).toBe("failed");
    expect((await hubGateway(async () => { throw new Error("hub 503"); }).send(job)).state).toBe("retry");
    expect((await hubGateway(async () => { throw new Error("fetch failed"); }).send(job)).state).toBe("retry");
  });
  test("the fake sends nothing and records the payload", async () => { const f = new FakeTextGateway(); await f.send(job); expect(f.sent).toHaveLength(1); });
});

describe("Search Console with the fake Google", () => {
  test("a due sync reads the figures and stores them; nothing runs when it is not due", async () => {
    const finished: Array<Record<string, unknown>> = [];
    const config = gscConfig({ origin: "https://zillions.example.test" });
    const r = await syncSearchConsole({ config, fake: true, pages: ["/", "/catalog"], db: { begin: async (pages) => ({ due: true, connected: true, refresh_token: null, inspect_max: 5, pages }), finish: async (p) => { finished.push(p); } } });
    expect(r.status).toBe("synced");
    expect(finished[0]).toMatchObject({ ok: true, property: "sc-domain:zillions.example.test", totals: { clicks: 3, impressions: 120 } });
    expect((finished[0]!.pages as unknown[]).length).toBe(1);
    expect((finished[0]!.inspected as Array<{ path: string }>).map((i) => i.path)).toEqual(["/"]);
    const idle = await syncSearchConsole({ config, fake: true, pages: [], db: { begin: async () => ({ due: false }), finish: async () => { throw new Error("must not run"); } } });
    expect(idle.status).toBe("not_due");
  });
  test("without the Google keys there is no consent address", () => { expect(gscConfig({ origin: "https://zillions.example.test" }).keys).toBeNull(); });
});

describe("games", () => {
  test("five games, each with a title", () => { expect(GAME_KINDS).toHaveLength(5); for (const k of GAME_KINDS) expect(GAME_TITLE[k]).toBeTruthy(); });
  test("the coin and the dice stay in range", () => {
    expect(coinFlip(() => 0)).toBe("heads"); expect(coinFlip(() => 0.99)).toBe("tails");
    expect(dieFace(() => 0)).toBe(1); expect(dieFace(() => 0.999999)).toBe(6); expect(dieFace(() => 1)).toBe(6);
  });
});

describe("guides in the portal", () => {
  test("staff see the staff guides, only an administrator sees the admin ones", () => {
    const staff = guidesFor("sales").map((g) => g.slug), admin = guidesFor("admin").map((g) => g.slug);
    expect(staff).toContain("staff-leads"); expect(staff).not.toContain("admin-settings"); expect(admin).toContain("admin-settings");
    for (const g of guidesFor("admin")) { expect(g.title.length).toBeGreaterThan(3); expect(g.html).not.toMatch(/<script/i); }
  });
});
