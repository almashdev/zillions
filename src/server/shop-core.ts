import 'server-only';
import { encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { call, clearCache, dbMessage } from './db';
import { env } from './env';
import { payments } from './fulfilment';
import { subscriptions } from '@/integrations/subscriptions';
import { domainEventFromFacts } from '@/integrations/subscriptions/core';
import { MAX_PHOTO_BYTES, savePhoto, saveDesign, sniffDesign } from './storage';
import { allowed } from './session';
import { shopFields } from '@/features/shop/fields';

// The print shop portal's writes, once: the site's server actions (shop-actions.ts) and the app's API routes
// (server/mobile/portals.ts) both call these, so a rule lives in one place. `me` is the signed-in customer's id.
export type CoreResult = { ok: boolean; message: string };
const STEPS = ['blanks_received', 'printing', 'printed', 'shipped', 'delivered', 'issue'] as const;
const TOO_MANY: CoreResult = { ok: false, message: 'Too many tries. Wait a minute and try again.' };

export async function shopJobStep(me: string, form: FormData): Promise<CoreResult> {
  if (!(await allowed('shop_act', 30))) return TOO_MANY;
  const step = String(form.get('_do') ?? '');
  if (!(STEPS as readonly string[]).includes(step)) return { ok: false, message: 'That action is not available.' };
  const p: Record<string, string> = {};
  for (const k of ['carrier', 'tracking', 'kind', 'note']) { const v = form.get(k); if (typeof v === 'string') p[k] = v.slice(0, 2000); }
  const checks = form.getAll('checks').filter((v): v is string => typeof v === 'string').slice(0, 20);
  try { await call('shop_job_act', me, String(form.get('id') ?? ''), step, { ...p, checks }); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: step === 'issue' ? 'Sent. Our production team has it and will reply.' : 'Saved.' };
}

export async function shopProfileSave(me: string, form: FormData): Promise<CoreResult> {
  try { await call('shop_profile_save', me, shopFields(form)); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Profile saved.' };
}

/** The shop's bank account for payouts (REQ-088): the number is encrypted here before it reaches the database; only the last
 *  four digits are ever shown again. */
export async function shopBankSave(me: string, form: FormData): Promise<CoreResult> {
  if (!(await allowed('shop_act', 30))) return TOO_MANY;
  const digits = String(form.get('account_no') ?? '').replace(/\D/g, '');
  let enc = '';
  if (digits.length >= 7 && digits.length <= 12) {
    try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { return { ok: false, message: 'Bank details cannot be saved right now. Try again later.' }; }
  }
  try {
    await call('shop_bank_save', me, { account_holder: String(form.get('holder') ?? '').slice(0, 120), institution_no: String(form.get('institution_no') ?? '').slice(0, 3),
      transit_no: String(form.get('transit_no') ?? '').slice(0, 5), account_no: enc, account_last4: enc ? last4(digits) : '' });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Saved. We check it with you before payouts use it.' };
}

/** The shop owner's store: name, colours, logo (PNG or JPEG, read from the bytes), markup, contact, own domain. */
export async function shopStoreSave(me: string, form: FormData): Promise<CoreResult> {
  if (!(await allowed('shop_store', 20))) return TOO_MANY;
  const p: Record<string, unknown> = {};
  for (const k of ['slug', 'name', 'tagline', 'primary', 'secondary', 'contact_email', 'contact_phone', 'custom_domain']) { const v = form.get(k); if (typeof v === 'string') p[k] = v.trim().slice(0, 200); }
  const markup = String(form.get('markup_pct') ?? '').trim();
  if (markup) { const n = Number(markup); if (!Number.isFinite(n)) return { ok: false, message: 'Enter the markup as a number, like 25.' }; p.markup_pct = n; }
  const logo = form.get('logo');
  if (logo instanceof File && logo.size > 0) {
    if (logo.size > 2_000_000) return { ok: false, message: 'The logo is larger than 2 MB. Save a smaller PNG or JPEG.' };
    const bytes = new Uint8Array(await logo.arrayBuffer());
    const kind = sniffDesign(bytes);
    if (!kind || !['png', 'jpg'].includes(kind.ext)) return { ok: false, message: 'Upload the logo as a PNG or JPEG.' };
    const saved = await saveDesign(bytes, 'designs');
    if (!saved.ok) return { ok: false, message: saved.message };
    p.logo_url = `/files/${saved.key}`;
  }
  try { await call('shop_store_save', me, p); }
  catch (e) { return { ok: false, message: dbMessage(e) }; }
  clearCache('tenant_map');
  return { ok: true, message: 'Store saved. Changes show on your store within a minute.' };
}

// ---------------------------------------------------------------- the own domain plan (0038): proven by DNS, then paid monthly
interface DomainContext { tenant_id: string; shop: string; email: string; domain: string; customer_id: string | null; sub_id: string | null; status: string | null; price_cents: number }

/** The hosted payment page of the provider for the monthly plan, back to Your store; null when card payments are not open. Throws the database's refusal. */
export async function domainCheckoutUrl(me: string): Promise<string | null> {
  const subs = subscriptions(), pay = payments();
  if (!subs || !pay) return null;
  const ctx = await call<DomainContext>('store_domain_context', me, { for: 'subscribe' });
  let customer = ctx.customer_id;
  if (!customer) {
    customer = (await pay.createCustomer({ email: ctx.email, name: ctx.shop, partyId: ctx.tenant_id, idempotencyKey: `domain-customer:${ctx.tenant_id}` })).id;
    await call('store_domain_customer_set', ctx.tenant_id, customer);
  }
  const back = `${env.origin}/shop/store`;   // the shop portal is only on the Zillions origin
  const c = await subs.checkout({ customerId: customer, domain: ctx.domain, amountCents: ctx.price_cents, tenantId: ctx.tenant_id, successUrl: `${back}?domain=paid`, cancelUrl: `${back}?domain=cancelled` });
  // the fake provider takes payment at once
  if (c.instant) { await call('store_domain_event', domainEventFromFacts(c.instant, ctx.tenant_id, false)); clearCache('tenant_map'); }
  return c.url;
}

/** The owner stops the plan: the domain stays on to the end of the paid month (at once when a payment is overdue). */
export async function domainStop(me: string): Promise<CoreResult> {
  try {
    const subs = subscriptions();
    if (!subs) return { ok: false, message: 'Card payments are not open yet. Write to us and we stop it for you.' };
    const ctx = await call<DomainContext>('store_domain_context', me, { for: 'cancel' });
    const facts = await subs.cancel(ctx.sub_id!, ctx.status === 'active');
    await call('store_domain_event', domainEventFromFacts(facts, ctx.tenant_id, facts.status === 'canceled'));
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  clearCache('tenant_map');
  return { ok: true, message: 'Stopped. Your own domain stays on to the end of the month you paid for, then your store is at its free address.' };
}

/** A print shop adds one quality check photo to a job: the bytes are checked and stored by the server under a key it
 *  builds; the database checks the job is the shop's, is open, and the photo is on the list (app.shop_qc_add). */
export async function addQcPhoto(me: string, req: Request, job?: string): Promise<CoreResult & { status: number }> {
  if (!(await allowed('shop_qc', 30))) return { ...TOO_MANY, status: 429 };
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES + 100_000) return { ok: false, message: 'The photo is larger than 15 MB.', status: 413 };
  let form: FormData;
  try { form = await req.formData(); } catch { return { ok: false, message: 'The photo could not be read.', status: 400 }; }
  const file = form.get('photo'), shot = String(form.get('shot') ?? '');
  const jobId = job ?? String(form.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(jobId)) return { ok: false, message: 'That job is not in your list.', status: 400 };
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose the photo first.', status: 400 };
  const saved = await savePhoto(new Uint8Array(await file.arrayBuffer()), 'qc');
  if (!saved.ok) return { ok: false, message: saved.message, status: 400 };
  try { await call('shop_qc_add', me, jobId, shot.slice(0, 40), saved.key, saved.contentType); }
  catch (e) { return { ok: false, message: dbMessage(e), status: (e as { code?: string })?.code === '42501' ? 403 : 400 }; }
  return { ok: true, message: 'Photo added.', status: 200 };
}
