import { describe, test, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { TEMPLATE_CODES, TEMPLATES } from "../../emails/templates";
import { layout, type Sender } from "../../emails/theme";
import { disputeKitSections, type DisputeKit } from "../../src/features/money/dispute-kit";
import { shapeFor } from "../../src/features/loader/skeletons";

const root = new URL("../../", import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), "utf8");
function files(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) files(p, ext, out); else if (ext.test(f)) out.push(p); }
  return out;
}
const sender: Sender = { origin: "https://zillions.example.test", fromName: "Zillions", fromAddress: "orders@zillions.example.test", replyTo: "hello@zillions.example.test", footerAddress: "Zillions, Ontario, Canada", supportEmail: "hello@zillions.example.test" };

describe("release 48 port", () => {
  test("the database test lists every template of the catalogue, so each has a topic in the notification choices", () => {
    const sql = read("db/tests/26_r48_port.sql");
    const block = sql.slice(sql.indexOf("insert into catalogue values"), sql.indexOf("select test.eq('every template belongs to a topic'"));
    const listed = [...block.matchAll(/\('([a-z_]+)'\)/g)].map((m) => m[1]!).sort();
    expect(listed).toEqual([...TEMPLATE_CODES].sort());
  });

  test("an email carries the link to the person's choices, and it is not an unsubscribe link", () => {
    const r = layout(TEMPLATES.customer_order_shipped!.build({ order_number: "Z-1", tracking: "T" }, { origin: sender.origin }), sender, null, null, `${sender.origin}/notifications/${"a".repeat(64)}`);
    expect(r.html).toContain("/notifications/" + "a".repeat(64));
    expect(r.html).toContain("Choose which emails, texts and alerts you get");
    expect(r.text).toContain("Your notification choices:");
    expect(r.html).not.toMatch(/unsubscribe/i);
  });

  test("the digest names each held email with its link", () => {
    const c = TEMPLATES.notify_digest!.build({ cadence: "daily", items: [{ template: "customer_order_shipped", vars: { order_number: "Z-10001", tracking: "1Z" } }, { template: "customer_rewards_earned", vars: { points: 40, order_number: "Z-10001", balance: 90 } }, { template: "no_such_template" }] }, { origin: sender.origin });
    expect(c.subject).toBe("Your Zillions daily update: 2 items");
    const text = layout(c, sender).text;
    expect(text).toContain("Z-10001");
    expect(text).not.toMatch(/undefined|null/);
  });

  test("the birthday email shows the credit code only when there is one", () => {
    const withCode = layout(TEMPLATES.customer_rewards_birthday!.build({ name: "Sam", points: 100, credit: "$25.00", code: "RWABCD1234", credit_days: 30 }, { origin: sender.origin }), sender).text;
    expect(withCode).toContain("RWABCD1234"); expect(withCode).toContain("$25.00");
    expect(layout(TEMPLATES.customer_rewards_birthday!.build({ name: "Sam", points: 100 }, { origin: sender.origin }), sender).text).not.toMatch(/code at checkout/);
  });

  test("the dispute kit opens with a cover letter and proves approval, quality check and delivery", () => {
    const kit: DisputeKit = {
      dispute: { id: "dp_test_1", status: "needs_response", amount_cents: 67800, reason: "product_not_received", evidence_due_at: "2026-12-01T00:00:00Z" },
      business: { name: "Zillions", origin: "https://zillions.example.test", support_email: "hello@zillions.example.test" },
      order: { id: "o1", number: "Z-10001", placed_at: "2026-11-01T15:00:00Z", paid_at: "2026-11-01T15:01:00Z", status: "delivered", total_cents: 67800, paid_cents: 67800, refunded_cents: 0, subtotal_cents: 60000, shipping_cents: 0, tax_cents: 7800, discount_cents: 0,
        customer_name: "Sam Example", customer_email: "sam@example.test", customer_phone: null, shipping_address: { line1: "1 Test St", city: "Toronto", province: "ON", postal_code: "M5V 2T6" }, tracking: "1Z999" },
      items: [{ quantity: 40, product_name: "Essential T-Shirt", print_method: "dtg", color: "Grey", line_total_cents: 60000 }],
      timeline: [{ at: "2026-11-01T15:01:00Z", what: "paid", note: null }],
      proofs: [{ version: 1, status: "approved", sent_at: "2026-11-02T15:00:00Z", decided_at: "2026-11-02T18:00:00Z", signed_by: "Sam Example" }],
      jobs: [{ number: "J-1", status: "delivered", carrier: "UPS", tracking: "1Z999", shipped_at: "2026-11-06T15:00:00Z", delivered_at: "2026-11-08T15:00:00Z", qc_checked_at: "2026-11-05T15:00:00Z", qc_photos: 4 }],
      emails: [{ template: "customer_order_shipped", queued_at: "2026-11-06T15:00:00Z", sent: true }], claims: [], payments: [{ kind: "payment", amount_cents: 67800, method: "card", at: "2026-11-01T15:01:00Z" }]
    };
    const s = disputeKitSections(kit);
    expect(s[0]!.title).toBe("Cover letter");
    const letter = s[0]!.lines.join(" ");
    expect(letter).toContain("approved the artwork proof"); expect(letter).toContain("signed by Sam Example"); expect(letter).toContain("4 photos"); expect(letter).toContain("UPS 1Z999"); expect(letter).toContain("$678.00 CAD");
    expect(s.map((x) => x.title)).toEqual(["Cover letter", "Order", "Payments", "Artwork proofs", "Production, quality check and delivery", "Order history", "Emails sent to the customer", "Problem reports"]);
    expect(JSON.stringify(s)).not.toMatch(/undefined|\[object/);
    expect(disputeKitSections({ ...kit, order: null, items: [], timeline: [], proofs: [], jobs: [], emails: [], payments: [] })[0]!.lines.join(" ")).toContain("could not be matched");
  });

  test("each address gets the skeleton shaped like its page", () => {
    expect(shapeFor("/")).toBe("home"); expect(shapeFor("/catalog")).toBe("models"); expect(shapeFor("/product/essential-tee")).toBe("model"); expect(shapeFor("/quote")).toBe("form");
    expect(shapeFor("/staff")).toBe("dashboard"); expect(shapeFor("/staff/orders")).toBe("table"); expect(shapeFor("/staff/orders/7f0bdd5a-0000-4000-8000-000000000000")).toBe("detail");
    expect(shapeFor("/account/orders")).toBe("cards"); expect(shapeFor("/shop")).toBe("hero"); expect(shapeFor("/shop/profile")).toBe("form");
  });

  test("every portal has a loading skeleton, and the public tree has none (a missing page must answer 404, not a streamed 200)", () => {
    for (const d of ["staff", "admin", "account/(skeleton)", "shop/(skeleton)"]) expect(read(`src/app/${d}/loading.tsx`)).toContain("RouteSkeleton");
    expect(() => read("src/app/loading.tsx")).toThrow();
  });
});

// The design rules of docs/almash-port/design-rules-reels.md that a machine can check, over every style sheet and component.
describe("design rules", () => {
  const css = files("src", /\.css$/);
  const tsx = files("src", /\.tsx$/);
  test("full-height areas use the visible screen (dvh), never 100vh", () => {
    // route handlers that answer their own HTML (src/app/**/route.ts) count too
    for (const f of [...css, ...tsx, ...files("src/app", /route\.ts$/)]) expect(read(f), f).not.toMatch(/(?<![\w-])100vh\b|\b(min-)?h-\[100vh\]/);
    expect(read("src/app/globals.css")).toContain(".min-h-screen { min-height: 100dvh; }");
  });
  test("UI transitions never use linear easing (spinners, shimmer and the progress bar's fade aside)", () => {
    for (const f of css) for (const line of read(f).split("\n")) if (/transition[^;]*\blinear\b/.test(line)) expect(line, f).toMatch(/opacity|bl-bar/);
    for (const f of tsx) expect(read(f), f).not.toMatch(/\bease-linear\b/);
  });
  test("no animation or transition runs longer than 300ms on a control (looping loaders, the hero drawing and the page bar aside)", () => {
    for (const f of tsx) for (const m of read(f).matchAll(/\bduration-(\d+)\b/g)) expect(Number(m[1]), `${f} ${m[0]}`).toBeLessThanOrEqual(300);
    const tokens = read("src/features/motion/tokens.css");
    for (const m of tokens.matchAll(/--mo-(fast|base|slow):\s*(\d+)ms/g)) expect(Number(m[2])).toBeLessThanOrEqual(300);
  });
  test("hover styles apply only where a pointer can hover", () => {
    expect(read("tailwind.config.ts")).toContain("hoverOnlyWhenSupported: true");
    for (const f of css) { const s = read(f).replace(/@media[^{]*\(hover: hover\)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, ""); expect(s, f).not.toMatch(/:hover/); }
  });
  test("fields are 16px on a phone, taps have no grey flash, pop-ups keep their own scroll", () => {
    const g = read("src/app/globals.css");
    expect(g).toContain("font-size: max(16px, 1em)"); expect(g).toContain("-webkit-tap-highlight-color: transparent"); expect(g).toContain("touch-action: manipulation"); expect(g).toContain("overscroll-behavior: contain");
  });
  test("email fields say so, number fields ask for the number pad, one-time codes are announced", () => {
    for (const f of tsx) {
      const s = read(f);
      for (const m of s.matchAll(/<input[^>]*name="email"[^>]*>/g)) expect(m[0], f).toMatch(/type="email"/);
      for (const m of s.matchAll(/<input[^>]*name="(?:otp|totp)"[^>]*>/g)) expect(m[0], f).toMatch(/one-time-code/);
    }
    expect(read("src/app/staff/break-glass/page.tsx")).toMatch(/name="code"[^>]*autoComplete="one-time-code"|autoComplete="one-time-code"[^>]*name="code"/);
  });
  test("borders of the new components use alpha colours", () => {
    expect(read("src/features/motion/tokens.css")).toMatch(/--bl-line:\s*rgb\(/);
  });
});

// The security checklist items a unit test can hold (the database items are db/tests/27_security_audit.sql).
import { clientIp, safeFields } from "../../src/lib/client-ip";
describe("security checklist", () => {
  const src = [...files("src/server", /\.tsx?$/), ...files("src/app/api", /\.tsx?$/), ...files("src/lib", /\.tsx?$/), ...files("src/integrations", /\.tsx?$/)].filter((f) => !/\.test\.tsx?$/.test(f));
  test("11: the caller's address comes from the front door's headers, never from X-Forwarded-For", () => {
    const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 10.0.0.1" }))).toBeNull();
    expect(clientIp(h({ "cf-connecting-ip": "203.0.113.9", "x-forwarded-for": "6.6.6.6", "x-real-ip": "172.64.1.1" }))).toBe("203.0.113.9");
    expect(clientIp(h({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
    expect(clientIp(h({ "cf-connecting-ip": "not an address; drop table" }))).toBeNull();
    for (const f of files("src", /\.tsx?$/)) if (!f.endsWith("client-ip.ts")) expect(read(f), f).not.toMatch(/x-forwarded-for/i);
    const caddy = read("infra/site.caddy");
    expect(caddy).toContain("request_header @client_not_cf -CF-Connecting-IP"); expect(caddy).toContain("request_header X-Real-IP {remote_host}");
    expect(caddy.match(/import zil_client_ip/g)?.length).toBe(1);
    // own domains belong to the server's router (REQ-041): a second https:// block here would take them from it
    expect(caddy).not.toMatch(/^\s*(https:\/\/|:443)\s*\{|on_demand/m);
  });
  test("13: no token, code or key on the server is made with Math.random", () => { for (const f of src) expect(read(f), f).not.toMatch(/Math\.random/); });
  test("14: secrets are compared in constant time", () => {
    for (const f of ["src/app/api/tick/route.ts", "src/app/api/ops/heartbeat/route.ts", "src/app/api/ops/fee-audit/route.ts", "src/lib/break-glass.ts"]) expect(read(f), f).toContain("timingSafeEqual");
    for (const f of src) expect(read(f), f).not.toMatch(/(===|!==)\s*env\.(tickSecret|sessionSecret|stripeWebhookSecret|hubCallSecret)\b|env\.(tickSecret|sessionSecret|stripeWebhookSecret|hubCallSecret)\s*(===|!==)\s*[a-z]/);
  });
  test("15, 18, 19, 3: no CBC cipher, no XML parser, no socket server, no SAML", () => {
    for (const f of src) expect(read(f), f).not.toMatch(/aes-\d+-cbc|createCipher\(|DOMParser|xml2js|fast-xml-parser|new WebSocketServer|saml/i);
    const deps = Object.keys((JSON.parse(read("package.json")) as { dependencies: Record<string, string> }).dependencies);
    for (const d of deps) expect(d).not.toMatch(/xml|saml|^ws$|socket\.io|graphql|jsonwebtoken|lodash|deepmerge/);
  });
  test("16: form fields cannot reach an object's prototype", () => {
    const fd = new FormData(); fd.set("__proto__", "x"); fd.set("constructor", "y"); fd.set("name", "Sam"); fd.set("_action", "z");
    const p = safeFields(fd);
    expect(Object.keys(p)).toEqual(["name"]); expect(Object.getPrototypeOf(p)).toBeNull(); expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
  test("6: a break-glass code is checked against the last accepted step", () => { expect(read("src/server/break-glass.ts")).toContain("local_admin_step"); });
  test("7: the patterns run on what visitors type are bounded (no nested repeats)", () => {
    const nested = /\([^()]*[+*][^()]*\)[+*]|\(\.\*\)[+*]/;   // (a+)+ or (.*)* shapes
    for (const f of src) for (const m of read(f).matchAll(/\/(?![*\/])((?:\\.|[^\/\n\\])+)\/[gimsuy]*\.(?:test|exec)\(/g)) expect(nested.test(m[1]!), `${f}: ${m[1]}`).toBe(false);
  });
  test("8: staff sign-in tokens pin their algorithm before any key is looked up", () => {
    expect(read("node_modules/@almash/kit/src/sso/verify.ts")).toMatch(/header\.alg !== 'EdDSA'\) return fail\('bad_alg'\)/);
    expect(read("node_modules/@almash/kit/src/internal/actor.ts")).toContain("jws.header.alg !== 'EdDSA'");
  });

  test("the BIMI logo is SVG Tiny PS: square, titled, no scripts, links, images, text or x/y on the root", () => {
    const svg = read("public/brand/zillions-bimi.svg");
    expect(svg).toMatch(/baseProfile="tiny-ps"/);
    expect(svg).toMatch(/version="1.2"/);
    expect(svg).toMatch(/<title>Zillions<\/title>/);
    const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    expect(vb && vb[1] === vb[2]).toBe(true);
    expect(svg).not.toMatch(/<(script|image|a|text|foreignObject|animate|style)\b|href=|<svg[^>]*\s(x|y)=/i);
    expect(Buffer.byteLength(svg)).toBeLessThan(32 * 1024);
  });
});

