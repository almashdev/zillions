import 'server-only';
import { randomUUID } from 'node:crypto';
import { pricedItems } from './carts';
import { priceCart } from './checkout';
import { call } from './db';
import { env } from './env';
import { str } from './http';
import { sha256 } from './session';

// A team fills in its own sizes: the organizer's list and the team member's answer. The site's /api/sizes and the app both call
// this. A browser proves an answer is its own with a random key it keeps; only the hash is stored.
export const LIST_TOKEN = /^[0-9a-f]{24}$/, MANAGE_TOKEN = /^[0-9a-f]{48}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export interface SizeList { title: string; color: string; sizes: string[]; open: boolean; closes_on: string | null; people: number; mine: { name: string; size: string; quantity: number } | null }
export interface ManagedList { token: string; title: string; color: string; sizes: string[]; status: string; open: boolean; closes_on: string | null; target: number | null; cart_line: Record<string, unknown> | null;
  quote_token: string | null; quote_number: string | null; used_at: string | null; used_sizes: Record<string, number> | null; counts: Record<string, number>; pieces: number;
  answers: Array<{ id: string; name: string; size: string; quantity: number; at: string }> }
export interface QuoteList { line_no: number; manage_token: string; pieces: number; target: number; used_sizes: Record<string, number> | null }

const keyHash = (v: unknown) => { const k = str(v, 80) ?? ''; return /^[A-Za-z0-9-]{16,80}$/.test(k) ? sha256(k) : null; };
const closes = (v: unknown) => { const d = str(v, 10) ?? ''; return DAY.test(d) ? d : null; };
export const shareLink = (token: string, origin: string = env.origin) => `${origin}/sizes/${token}`;

export async function sizesDo(what: string, b: Record<string, unknown>, tenantId?: string): Promise<Record<string, unknown> & { ok: boolean; message?: string }> {
  if (what === 'make') {
    const quote = str(b.quote, 64);
    // a cart line is read and priced like at checkout, so what the organizer's page later puts in a cart is always whole
    const line = !quote && b.cart_line && typeof b.cart_line === 'object' ? (b.cart_line as Record<string, unknown>) : null;
    const kept = line ? { ...pricedItems([line], await priceCart([line]))[0], id: str(line.id, 60) ?? '' } : null;
    const r = await call<{ token: string; manage_token: string }>('size_list_make', quote
      ? { quote_token: quote, line_no: Number.isInteger(b.line) ? b.line : 0, closes_on: closes(b.closes_on) }
      : { title: str(b.title, 200) ?? '', color: str(b.color, 60) ?? '', sizes: Array.isArray(b.sizes) ? b.sizes.slice(0, 24) : [], cart_line: kept, closes_on: closes(b.closes_on), tenant_id: tenantId ?? null });
    return { ok: true, ...r };
  }
  if (what === 'view' || what === 'answer') {
    const token = str(b.token, 40) ?? '', key = keyHash(b.key), made = key ? undefined : randomUUID();   // the app gets its key from here
    if (!LIST_TOKEN.test(token)) return { ok: false, message: 'This list could not be found. Ask for the link again.' };
    const list = what === 'view' ? await call<SizeList | null>('size_list_view', token, key ?? '')
      : await call<SizeList>('size_list_answer', token, key, { name: str(b.name, 80) ?? '', size: str(b.size, 12) ?? '', quantity: Number.isInteger(b.quantity) ? b.quantity : 1 });
    return list ? { ok: true, list, key: made } : { ok: false, message: 'This list could not be found. Ask for the link again.' };
  }
  const token = str(b.token, 64) ?? '';
  if (!MANAGE_TOKEN.test(token)) return { ok: false, message: 'This list could not be found.' };
  if (what === 'manage') { const list = await call<ManagedList | null>('size_list_manage', token); return list ? { ok: true, list } : { ok: false, message: 'This list could not be found.' }; }
  if (!['close', 'open', 'last_day', 'remove', 'add', 'use'].includes(what)) return { ok: false, message: 'That is not something this list can do.' };
  const list = await call<ManagedList>('size_list_do', token, what, { id: str(b.id, 40) ?? '', name: str(b.name, 80) ?? '', size: str(b.size, 12) ?? '', quantity: Number.isInteger(b.quantity) ? b.quantity : 1, closes_on: closes(b.closes_on) });
  return { ok: true, list };
}
