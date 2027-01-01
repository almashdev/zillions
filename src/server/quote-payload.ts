import { typedMoney } from '@/lib/typed-money';
import 'server-only';

/** The quote draft a staff form sends, as the door's quote_save reads it (one copy: the site's form and the app's). The lines
 *  arrive as JSON with money in cents; the discount is typed in dollars. The database checks every line. */
export function quotePayload(get: (k: string) => string | null | undefined): { ok: true; p: Record<string, unknown> } | { ok: false; message: string } {
  let lines: unknown;
  try { lines = JSON.parse(String(get('lines') ?? '[]')); } catch { return { ok: false, message: 'The lines could not be read. Reload the page.' }; }
  const cents = (v: string | null | undefined) => { const n = Math.round(Number(typedMoney(v ?? '0')) * 100); return Number.isFinite(n) && n >= 0 ? n : -1; };
  const discount = cents(get('discount'));
  if (discount < 0) return { ok: false, message: 'The discount is an amount of 0 or more.' };
  return { ok: true, p: { id: String(get('id') ?? '') || null, lead: String(get('lead') ?? '') || null, name: String(get('customer_name') ?? ''), email: String(get('customer_email') ?? ''), phone: String(get('customer_phone') ?? ''), lines, discount_cents: discount,
    valid_days: String(get('valid_days') ?? '') || null, speed_tier: String(get('speed_tier') ?? 'standard'), note: String(get('note') ?? ''), tell: get('tell') === 'off' ? 'off' : 'on' } };
}

/** What saving a quote says: nothing changed, the customer has the new price, or staff chose no email. */
export const SAVED = { same: 'Nothing changed, so nothing was sent.', told: 'Changed. The customer has the new price by email, on the same link.', quiet: 'Changed. The customer was not emailed.', draft: 'Saved.' } as const;
export const savedAs = (r: { message?: string; version?: number }, told: boolean): keyof typeof SAVED => (r.message ? 'same' : !r.version ? 'draft' : told ? 'told' : 'quiet');
