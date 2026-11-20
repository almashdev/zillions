// The caller's network address, for rate limits, the bot check and the signing record (security checklist 11).
// Only two headers are believed, and both are set by our own front door (infra/site.caddy):
//   - CF-Connecting-IP: Caddy removes it from any request that did not come from a Cloudflare address, so when it is
//     here it was written by Cloudflare;
//   - X-Real-IP: written by Caddy from the connection itself, replacing whatever the caller sent.
// X-Forwarded-For is never read: its left side is whatever the caller typed.
const IP = /^(?:\d{1,3}(?:\.\d{1,3}){3}|[0-9a-f:]{2,45})$/i;
export function clientIp(get: (name: string) => string | null | undefined): string | null {
  for (const name of ['cf-connecting-ip', 'x-real-ip']) {
    const v = (get(name) ?? '').trim();
    if (v && v.length <= 45 && IP.test(v)) return v;
  }
  return null;
}

/** Form fields as a plain record with no inherited keys; names that could reach an object's prototype are dropped (checklist 16). */
const UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);
export function safeFields(form: FormData, max = 4000): Record<string, string> {
  const p: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [k, v] of form.entries()) if (!k.startsWith('_') && !k.startsWith('$') && !UNSAFE.has(k) && k.length <= 64 && typeof v === 'string') p[k] = v.slice(0, max);
  return p;
}
