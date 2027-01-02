import { typedMoney } from '@/lib/typed-money';
import { count } from '@/lib/count';
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { createSignRequest } from '@almash/kit/esign';
import { INPUT_FIELDS } from '@/features/investors/model';
import { payoutLinesFromCsv } from '@/lib/csv';
import { shopFields } from '@/features/shop/fields';
import { dbMessage } from './db';
import { portalKey } from './partners';
import { esign } from './proofs';
import { door, type Staff } from './session';

// The cores of the staff forms that need the form read first (partner, print shop, investor, investment agreement,
// company model, channel key): one copy, called by the site's form actions (which add the sign-in redirect, the page
// refresh and the redirect) and by the native app (src/server/mobile/custom.ts). Each takes the signed-in person and
// the form, and answers the words to show.
export interface CoreResult { ok: boolean; message: string; id?: string; key?: string }

export async function partnerSaveCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const id = String(form.get('id') ?? '');
  const p: Record<string, unknown> = {};
  for (const k of ['name', 'email', 'code', 'kind', 'notes', 'status']) { const v = form.get(k); if (typeof v === 'string' && v.trim()) p[k] = v.trim().slice(0, 2000); }
  const pct = String(form.get('commission_pct') ?? '').trim();
  if (pct) p.commission_pct = Number(typedMoney(pct));
  if (id) p.id = id;
  if (!id || form.get('new_key') === 'on') { const k = portalKey(); p.portal_sha256 = k.hash; p.portal_token = k.token; }
  if (!id) {
    const missing = [!p.name && 'the name', !p.email && 'the email', !p.code && 'the link code'].filter(Boolean);
    if (missing.length) return { ok: false, message: `Add ${missing.join(', ')}.` };
  }
  try { await door(staff, 'staff_do', 'partner_save', p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: id ? (p.portal_token ? 'Saved. A new private link is on its way to the partner.' : 'Saved.') : 'Partner added. Their link and private page are on their way by email.' };
}

export async function printShopSaveCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const p: Record<string, unknown> = { ...shopFields(form), id: String(form.get('id') ?? '') || undefined };
  if (!p.id) { p.slug = String(form.get('slug') ?? ''); p.email = String(form.get('email') ?? ''); p.name = String(form.get('name') ?? ''); }
  if (p.id && form.get('members') !== null) p.is_test = form.get('is_test') === 'on';
  if (form.get('members') !== null) p.members = String(form.get('members')).split(/[\s,;]+/).filter((x) => x.includes('@'));
  try { const r = await door<{ id: string }>(staff, 'admin_do', 'print_shop_save', p); return { ok: true, message: 'Saved.', id: r.id }; }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
}

export async function investorSaveCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const id = String(form.get('id') ?? '');
  const p: Record<string, unknown> = {};
  for (const k of ['name', 'email', 'phone', 'notes', 'status']) { const v = form.get(k); if (typeof v === 'string' && v.trim()) p[k] = v.trim().slice(0, 1000); }
  if (id) p.id = id;
  if (!id) { const missing = [!p.name && 'the name', !p.email && 'the email'].filter(Boolean); if (missing.length) return { ok: false, message: `Add ${missing.join(' and ')}.` }; }
  if (!id || form.get('new_key') === 'on') { const k = portalKey(); p.portal_sha256 = k.hash; p.portal_token = k.token; }
  try { await door(staff, 'admin_do', 'investor_save', p); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: id ? (p.portal_token ? 'Saved. A new private link is on its way.' : 'Saved.') : 'Investor added. Their private page link is on its way by email.' };
}

export async function investmentSendCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const id = String(form.get('id') ?? '');
  try {
    const f = await door<{ investment_id: string; investor_id: string; signer_name: string; signer_email: string; fields: Record<string, string> }>(staff, 'admin_read', 'investment_agreement_fields', { id });
    const r = await createSignRequest(esign, { staffId: staff.id, kind: 'investment_agreement', subject: `investment:${f.investment_id}`, partyId: f.investor_id, signerName: f.signer_name,
      signerEmail: f.signer_email, fields: f.fields, expiresIn: '30 days' });
    await door(staff, 'admin_do', 'investment_agreement_link', { id, sign_request_id: r.id, token: r.token });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'The agreement is on its way to the investor to sign.' };
}

export async function modelSaveCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const inputs: Record<string, unknown> = {};
  for (const f of INPUT_FIELDS) {
    const v = String(form.get(f.key) ?? '').trim();
    if (f.key === 'launchMonth') { if (!/^\d{4}-\d{2}$/.test(v)) return { ok: false, message: 'Write the first month as YYYY-MM.' }; inputs[f.key] = v; continue; }
    if (v === '') { if (f.nullable) inputs[f.key] = null; continue; }
    const n = Number(v);
    if (!Number.isFinite(n)) return { ok: false, message: `${f.label}: write a number.` };
    inputs[f.key] = n;
  }
  for (const k of ['hires', 'raises', 'oneTime']) {
    const v = String(form.get(k) ?? '').trim();
    if (!v) { inputs[k] = []; continue; }
    try { const x = JSON.parse(v); if (!Array.isArray(x)) throw new Error('list'); inputs[k] = x.slice(0, 50); }
    catch { return { ok: false, message: `${k}: write a list in brackets, like [{"month":"2027-03","amount":25000}].` }; }
  }
  try { await door(staff, 'admin_do', 'finance_model_save', { inputs }); } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Saved. The sheets below use the new assumptions.' };
}

export async function channelKeyMakeCore(staff: Staff, form: FormData): Promise<CoreResult> {
  const key = `zch_${randomBytes(24).toString('base64url')}`;
  try {
    await door(staff, 'staff_do', 'channel_key_make', { partner_id: String(form.get('partner_id') ?? ''), label: String(form.get('label') ?? ''),
      key_sha256: createHash('sha256').update(key).digest('hex'), key_hint: key.slice(-4).replace(/-/g, '_') });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Key made. Copy it now: it is shown only once.', key };
}

/** The card provider's itemized payout file, already read as text: the site's form (money-actions.ts) and the app share it. */
export async function payoutImportCore(staff: Staff, name: string, text: string): Promise<CoreResult> {
  const parsed = payoutLinesFromCsv(text);
  if (parsed.problem) return { ok: false, message: parsed.problem };
  try {
    const r = await door<{ saved: number; already_in: number; skipped: number }>(staff, 'staff_do', 'payout_file_import', { name: name.slice(0, 200), rows: parsed.rows });
    return { ok: true, message: `${count(r.saved, 'line')} saved.${r.already_in ? ` ${r.already_in} ${r.already_in === 1 ? 'was' : 'were'} already in.` : ''}${r.skipped ? ` ${r.skipped} could not be read.` : ''}` };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
