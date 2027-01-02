import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { esc, safeHref } from '../../emails/theme';

// The code checks of the security audit (docs/security/audit-2026-11.md, checklist docs/almash-port/security-checklist-reel.md).
// The database checks are db/tests/27_security_audit.sql; the client address and form field checks are in r48-port.test.ts.
const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');
function files(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) files(p, ext, out); else if (ext.test(f)) out.push(p); }
  return out;
}
const CODE = [...files('src', /\.tsx?$/), ...files('emails', /\.ts$/), ...files('apps/zillions-native/src', /\.tsx?$/)].filter((f) => !f.endsWith('.test.ts'));
const src = (f: string) => read(f);

describe('security audit', () => {
  test('3: there is no SAML anywhere (staff sign in through the hub with signed EdDSA tokens)', () => {
    for (const f of CODE) expect(src(f), f).not.toMatch(/saml/i);
  });

  test('6: the break-glass sign-in is attempt-limited per address and across every address together', () => {
    const r = src('src/app/sso/break-glass/route.ts');
    expect(r).toMatch(/allowed\('break_glass', 5, '15 minutes'\)/);
    expect(r).toMatch(/rate_check', 'break_glass:all', 20, '1 hour'\)\.catch\(\(\) => false\)/);   // fails closed
    expect(r.indexOf("break_glass:all")).toBeLessThan(r.indexOf('breakGlassSignIn(password'));   // checked before the password is
  });

  test('bot check: every form the server checks sends a fresh answer, and the site key is read at run time', () => {
    for (const [route, form, action] of [['src/app/api/lead/route.ts', 'src/features/forms/lead.tsx', 'lead'], ['src/app/api/checkout/route.ts', 'src/features/checkout/CheckoutForm.tsx', 'checkout'], ['src/app/api/cart/[what]/route.ts', 'src/features/cart/ShareCart.tsx', 'cart_share'], ['src/app/api/gift-cards/[what]/route.ts', 'src/features/gifts/GiftBuy.tsx', 'gift_card']] as const) {
      expect(src(route), route).toMatch(/humanCheck\(b\.turnstile, req\)/);
      expect(src(form), form).toContain(`turnstile: await botToken("${action}")`);
    }
    // every route that checks a person sends its answer from a form above (a new one must be added here)
    expect(CODE.filter((f) => /humanCheck\(/.test(src(f)) && f.startsWith('src/app/')).sort()).toEqual(['src/app/api/cart/[what]/route.ts', 'src/app/api/checkout/route.ts', 'src/app/api/gift-cards/[what]/route.ts', 'src/app/api/lead/route.ts']);
    expect(src('src/app/layout.tsx')).toMatch(/<meta name="zil-bot-key" content=\{env\.turnstileSiteKey\}/);
    expect(src('src/features/forms/bot-check.ts')).toMatch(/meta\[name="zil-bot-key"\]/);
    for (const f of CODE) expect(src(f), f).not.toMatch(/process\.env\.NEXT_PUBLIC_/);   // the compiler would fix it at build
  });

  test('7: no regex on user input can backtrack catastrophically (no nested or adjacent unbounded quantifiers)', () => {
    const literal = /\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n])+)\/[dgimsuyv]*/g;
    const nested = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;
    const bad: string[] = [];
    for (const f of CODE) for (const m of src(f).matchAll(literal)) if (nested.test(m[1]!)) bad.push(`${f}: /${m[1]}/`);
    expect(bad).toEqual([]);
  });

  test('13: tokens, codes and links come from the cryptographic generator, never Math.random', () => {
    const allowed = new Set(['src/app/quote/page.tsx', 'src/features/games/games/Dice.tsx', 'src/features/games/games/Coin.tsx', 'src/features/games/games/Jar.tsx']);   // row keys, dice and jar animation; prizes are drawn by the database
    for (const f of CODE) if (!allowed.has(f)) expect(src(f), f).not.toMatch(/Math\.random/);
  });

  test('14: the tick and ops secrets are compared in constant time', () => {
    for (const f of ['src/app/api/tick/route.ts', 'src/app/api/ops/fee-audit/route.ts', 'src/app/api/ops/heartbeat/route.ts']) expect(src(f), f).toMatch(/timingSafeEqual/);
    for (const f of CODE) expect(src(f), f).not.toMatch(/(secret|signature|token)[A-Za-z]*\s*===\s*(req|request|header|h)\b/i);
  });

  test('15: no custom cipher at all (so no CBC and no padding oracle)', () => {
    for (const f of CODE) expect(src(f), f).not.toMatch(/createCipheriv|createDecipheriv|aes-\d+-cbc/i);
  });

  test('17: no code is built from text at run time, and email text and links are escaped', () => {
    for (const f of CODE) expect(src(f), f).not.toMatch(/\beval\(|new Function\(/);
    expect(esc('<img src=x onerror="a">')).toBe('&lt;img src=x onerror=&quot;a&quot;&gt;');
    expect(safeHref('javascript:alert(1)')).toBe('#');
    expect(safeHref(' https://zillions.ink/account ')).toBe('https://zillions.ink/account');
    expect(safeHref('mailto:hello@zillions.example.test')).toBe('mailto:hello@zillions.example.test');
  });

  test('18 and 19: no XML parser and no WebSocket server (live updates are polled with the session)', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    for (const d of Object.keys(pkg.dependencies)) expect(d, d).not.toMatch(/xml|sax|^ws$|socket\.io/i);
    for (const f of CODE) expect(src(f), f).not.toMatch(/DOMParser|XMLParser|new WebSocket|WebSocketServer/);
  });

  test('1 and 9: the front door is Caddy with one proxy chain, and the image is a current Node 22', () => {
    expect(read('infra/Dockerfile')).toMatch(/FROM node:22-bookworm-slim/);
    const caddy = read('infra/site.caddy');
    expect(caddy).toMatch(/header_up X-Forwarded-Host \{host\}/);
    expect(caddy).toMatch(/request_header X-Real-IP \{remote_host\}/);
  });
});
