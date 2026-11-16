import 'server-only';
import { createHash } from 'node:crypto';
import { call } from './db';
import { allowed } from './session';

// The reseller channel: the catalogue as a partner's feed and widget (public, by the partner's code) and as the keyed
// channel API. Every link in it goes through the partner's referral link, so an order credits the partner.
export type ChannelProduct = { slug: string; name: string; type: string | null; brand: string | null; description: string | null; image: string | null; colors: string[]; methods: string[]; from_price_cents: number; currency: 'CAD'; url: string };
export type PartnerFeed = { partner: string; code: string; products: ChannelProduct[] };

export const feedOf = (code: string): Promise<PartnerFeed | null> =>
  /^[a-z0-9-]{3,40}$/i.test(code) ? call<PartnerFeed | null>('partner_feed', code.toLowerCase(), 200) : Promise.resolve(null);

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'x-robots-tag': 'noindex' };
/** The channel API: a bearer key, at most 120 reads a minute per caller; only the key's hash reaches the database. */
export async function channelApi(req: Request, slug: string | null): Promise<Response> {
  const key = /^Bearer\s+(zch_[A-Za-z0-9_-]{20,80})$/.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!key) return new Response(JSON.stringify({ ok: false, message: 'Send your channel key as Authorization: Bearer <key>.' }), { status: 401, headers: { ...JSON_HEADERS, 'www-authenticate': 'Bearer' } });
  if (!(await allowed('channel', 120))) return new Response(JSON.stringify({ ok: false, message: 'Too many reads. Wait a minute and try again.' }), { status: 429, headers: { ...JSON_HEADERS, 'retry-after': '60' } });
  const r = await call<{ partner: string; products: ChannelProduct[] } | null>('channel_read', createHash('sha256').update(key).digest('hex'), slug);
  if (!r) return new Response(JSON.stringify({ ok: false, message: 'That key is not active.' }), { status: 401, headers: JSON_HEADERS });
  if (slug !== null && r.products.length === 0) return new Response(JSON.stringify({ ok: false, message: 'No product has that slug.' }), { status: 404, headers: JSON_HEADERS });
  return new Response(JSON.stringify(slug !== null ? { ok: true, product: r.products[0] } : { ok: true, partner: r.partner, count: r.products.length, products: r.products }), { headers: { ...JSON_HEADERS, 'cache-control': 'private, no-store' } });
}
