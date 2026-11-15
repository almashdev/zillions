import 'server-only';
import { cookies } from 'next/headers';
import { call } from './db';
import { newToken, sha256 } from './session';

// Referral partners (db 0036): the link cookie, the order's partner, and the partner's keyed page.
export const PARTNER_COOKIE = 'zil_ref';

/** The partner code the buyer came by, when its cookie is there. */
export async function partnerCode(): Promise<string | null> {
  const v = (await cookies()).get(PARTNER_COOKIE)?.value ?? '';
  return /^[a-z0-9-]{3,30}$/.test(v) ? v : null;
}

/** Give a new order the partner of the link (the database keeps it once, and never on a store order). */
export async function creditPartner(orderId: string): Promise<void> {
  const code = await partnerCode();
  if (code) await call('order_partner_set', orderId, code).catch(() => {});
}

/** A fresh portal key: the raw key goes in the partner's email only, the database keeps its hash. */
export function portalKey(): { token: string; hash: string } { const token = newToken(); return { token, hash: sha256(token) }; }

export interface PartnerPortal {
  name: string; code: string; status: string; commission_pct: number; clicks: number; pending_cents: number; approved_cents: number; paid_cents: number; approve_days: number; cookie_days: number;
  commissions: Array<{ order_number: string; on: string; amount_cents: number; status: string }>;
}
export async function partnerPortal(token: string): Promise<PartnerPortal | null> {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return call<PartnerPortal | null>('partner_portal', sha256(token));
}
