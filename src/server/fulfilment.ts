import 'server-only';
import { count } from '@/lib/count';
import type { Track } from '@almash/kit/steps';
import { createHash } from 'node:crypto';
import { createSignRequest } from '@almash/kit/esign';
import { airwallexPayoutsApi, connectOnboarding, connectRefresh, fakePayments, queueManualPayouts, runAirwallexPayouts, runPayouts, type AirwallexPayoutsApi, type FakePayments, type PaymentsAdapter, type PaymentsDb } from '@almash/kit/payments';
import { decryptField, fieldKeysFromEnv } from '@almash/kit/security';
import { call, callNamed, type Arg } from './db';
import { env } from './env';
import { esign } from './proofs';
import { currentCustomer, type Customer } from './session';
import { serveStored } from './storage';
import { isSourcing } from '@/features/shop/labels';
import { lineFiles } from '@/lib/editor/sides';
import type { AppFunction } from '@/lib/db/types';

// The fulfilment chain on the server side (db/migrations/0031_fulfilment.sql): the print shop portal (members sign in
// with the customer email link), the provider's purchase order link, the partner agreement (kit e-sign) and the shop
// payouts (kit payout queue; sent by e-Transfer from an Admin To do). The database decides every rule; this file only carries calls.

export interface ShopJob {
  id: string; number: string; status: string; issue: string | null; issue_note: string | null; quantity: number; item: string; product_name: string; color: string; print_method: string;
  locations: string[]; sizes: Array<{ size: string; qty: number }>; print_due: string | null; ship_due: string | null; carrier: string | null; tracking: string | null; payout_cents: number;
  white_label: boolean; created_at: string; ready_to_print: boolean; order_number: string; revenue_cents?: number; platform_fee_cents?: number; blanks_cost_cents?: number;
  specs?: Record<string, unknown>; reprint?: boolean; qc?: Qc;
  ship_to?: { name: string; line1?: string; line2?: string; city?: string; province?: string; postal_code?: string } | null; design_key?: string | null; render_key?: string | null;
  proof?: { id: string; version: number; content_type: string } | null;
  blanks?: { po_number: string; status: string; expected_on: string | null; carrier: string | null; tracking: string | null; lines: Array<{ style: string; color: string; size: string; qty: number }> } | null;
  events?: Array<{ at: string; kind: string; actor: string; note: string | null }>;
}
/** The quality check of a job (0034): the photos due before a step, the checks ticked when printed. */
export interface Qc {
  enabled: boolean; checked_at: string | null;
  shots: Array<{ code: string; label: string; before: string; photo_id: string | null; at: string | null }>;
  checks: Array<{ code: string; label: string }>;
}
export interface ShopAgreement { signed: { at: string; version: number; name: string; document_id: string | null; hold_days: string | null } | null; waiting: { why: string; sign_by: string; asked_at: string; reminders: number; late: boolean; version: number } | null }
export interface ShopFees { payout_days: number; platform_fee: number | null; changes: Array<{ what: 'platform_fee' | 'payout_days'; was: string; value: string; starts_on: string; note: string }> }
export interface ShopHome {
  shop: { id: string; name: string; slug: string; status: string; email: string; phone: string | null; contact_name: string | null; address: Record<string, string>; capabilities: string[];
    service_provinces: string[]; capacity_per_day: number; turnaround_days: number | null; agreement_signed_at: string | null; open_pieces: number; role: 'owner' | 'staff' };
  rates: Array<{ method: string; unit_cents: number; extra_location_cents: number; setup_cents: number }>;
  payout_account: { payouts_enabled: boolean; details_submitted: boolean; currently_due: string[] } | null;
  bank_added: boolean;
  /** What it signed and, when a new version came, what waits and by when (0245). */
  agreement: ShopAgreement;
  fees: ShopFees;
  /** The documents staff asked for or sent back (0246). */
  documents_due: string[];
  /** Its guided steps: null when the shop is paused or ended. */
  steps: Track | null;
  jobs: ShopJob[];
  payouts: Array<{ reference: string; amount_cents: number; status: string; eligible_at: string; sent_at: string | null }>;
}

/** What a shop reads of a job's history: finding the blanks is our work, so no provider is named and no sourcing problem shows. */
const shopEvents = (all: NonNullable<ShopJob['events']>) => {
  const seen = all.filter((e) => !(e.kind.startsWith('issue:') && isSourcing(e.kind.slice(6))));
  const problem = seen.some((e) => e.kind.startsWith('issue:'));
  return seen.filter((e) => problem || e.kind !== 'issue_cleared').map((e) => (['routed', 'po_checked', 'po_sent', 'po_confirmed', 'issue_cleared'].includes(e.kind) ? { ...e, note: null } : e));
};
/** What a shop gets of a job: no amount the customer paid, no blanks provider, and the artwork only once the customer approved the proof. */
const guardedSpecs = <T extends ShopJob>(j: T): T => (j.specs ? { ...j, specs: Object.fromEntries(Object.entries(j.specs).filter(([k]) => !k.endsWith('_cents') && (j.ready_to_print || k !== 'sides'))) } : j);
export const guarded = <T extends ShopJob>(j: T): T => ({ ...guardedSpecs(j), ...(j.events && { events: shopEvents(j.events) }), ...(isSourcing(j.issue) && { issue_note: null }) });
export async function shopHome(customerId: string): Promise<ShopHome | null> {
  const h = await call<ShopHome | null>('shop_home', customerId);
  return h && { ...h, jobs: h.jobs.map(guarded) };
}
/** The signed-in person and their shop, or nulls. */
export async function currentShop(): Promise<{ me: Customer | null; home: ShopHome | null }> {
  const me = await currentCustomer();
  if (!me) return { me: null, home: null };
  return { me, home: await shopHome(me.id) };
}

export async function shopJob(customerId: string, jobId: string): Promise<ShopJob | null> {
  if (!/^[0-9a-f-]{36}$/.test(jobId)) return null;
  const j = await call<ShopJob | null>('shop_job', customerId, jobId);
  return j && guarded(j);
}

const EXT_TYPE: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf' };
/** A job's artwork, mockup or approved proof, for a member of the job's shop once the artwork is approved. */
export async function shopJobFile(customerId: string, jobId: string, which: string): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/.test(jobId)) return new Response('Not found', { status: 404 });
  if (!['design', 'render', 'proof'].includes(which)) {   // a file of one side: shop_job gives it only to the job's own shop, and only once it can print
    const j = await shopJob(customerId, jobId), side = j?.ready_to_print ? lineFiles(j.specs, j.design_key, j.render_key).find((x) => x.which === which) : undefined;
    if (!j || !side) return new Response('Not found', { status: 404 });
    const type = side.key.split('.').pop() ?? '';
    return serveStored({ storage_key: side.key, content_type: EXT_TYPE[type] ?? 'application/octet-stream', filename: `${which}-${j.number}.${type}` }, !which.endsWith('-render'));
  }
  const f = await call<{ storage_key: string; content_type: string | null; filename: string } | null>('shop_job_file', customerId, jobId, which);
  if (!f) return new Response('Not found', { status: 404 });
  const ext = f.storage_key.split('.').pop() ?? '';
  return serveStored({ storage_key: f.storage_key, content_type: f.content_type ?? EXT_TYPE[ext] ?? 'application/octet-stream', filename: f.filename.includes('.') ? f.filename : `${f.filename}.${ext}` }, which === 'design');
}

/** The partner agreement: a fresh sign link for the shop (kit e-sign); the page opens it at once. */
export async function startShopAgreement(customerId: string): Promise<string> {
  const f = await call<Record<string, string | boolean> | null>('shop_agreement_fields', customerId);
  if (!f) throw new Error('not a shop member');
  const fields = { shop_name: String(f.shop_name), shop_city: String(f.shop_city), signer_name: String(f.signer_name), rates: String(f.rates), payout_hold_days: String(f.payout_hold_days) };
  const r = await createSignRequest(esign, { staffId: null, kind: 'print_shop_agreement', subject: `print_shop:${f.shop_id}`, partyId: String(f.shop_id), signerName: String(f.signer_name),
    signerEmail: String(f.signer_email), fields, expiresIn: '14 days' });
  await call('shop_agreement_link', customerId, r.id);
  return r.token;
}

/** The signed copy of the shop's agreement, for its own members. */
export const shopAgreementCopy = async (customerId: string): Promise<Response> => serveStored(await call<{ storage_key: string; content_type: string; filename: string | null } | null>('shop_agreement_copy', customerId));

// ---------------------------------------------------------------- the provider's link
export interface PurchaseOrder {
  number: string; status: string; provider_name: string; ship_to: Record<string, string>; total_cents: number; expected_on: string | null; carrier: string | null; tracking: string | null;
  provider_ref: string | null; sent_at: string; lines: Array<{ provider_sku: string | null; style: string; color: string; size: string; qty: number; cost_cents: number }>;
}
export async function purchaseOrder(token: string): Promise<PurchaseOrder | null> {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  return call<PurchaseOrder | null>('po_for_token', sha256Hex(token));
}
export async function purchaseOrderAct(token: string, action: 'confirm' | 'shipped' | 'problem', p: Record<string, string>): Promise<void> {
  if (!/^[0-9a-f]{48}$/.test(token)) throw Object.assign(new Error('This link is not valid any more. Reply to the purchase order email.'), { code: '22023' });
  await call('po_provider_act', sha256Hex(token), action, p);
}
// the purchase order token is made by the database (48 hex), hashed the same way there (app.sha256_hex)
const sha256Hex = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

// ---------------------------------------------------------------- payouts (kit payout queue, manual e-Transfer To dos)
export const payDb: PaymentsDb = { rpc: (fn, args) => callNamed(fn as AppFunction, (args ?? {}) as Record<string, Arg>) };
const gf = globalThis as unknown as { __zilFakePay?: PaymentsAdapter };   // one memory for every page and route
/** Owner rule 2026-11-24: no payouts through a card processor. Production: none (each payout due
 *  becomes an Admin To do, sent by e-Transfer); the in-memory fake everywhere else (nothing leaves the server). */
export function payments(): PaymentsAdapter | null {
  return env.isProduction ? null : (gf.__zilFakePay ??= fakePayments());
}

/** The shop owner sets up the payout account (tests only: in production payouts go by e-Transfer, nothing to set up). */
export async function shopPayoutSetup(home: ShopHome, origin: string): Promise<string> {
  const p = payments();
  if (!p) throw new Error('Nothing to set up: Zillions sends your payouts by Interac e-Transfer to your shop email.');
  const existing = await call<string | null>('connect_account_of', home.shop.id);
  const returnUrl = `${origin}/shop/payouts?back=1`;
  const r = await connectOnboarding(p, payDb, { party: { id: home.shop.id, email: home.shop.email, name: home.shop.name }, accountId: existing, country: 'CA', refreshUrl: `${origin}/shop/payouts`, returnUrl });
  // the fake provider has no hosted form: the account is completed here and the person goes straight back
  if (p.mode === 'fake') { await (p as FakePayments).completeOnboarding(r.accountId); return returnUrl; }
  return r.url;
}
/** The return page: read the account from the provider and keep what it says. */
export async function shopPayoutRefresh(home: ShopHome): Promise<void> {
  const p = payments();
  const id = await call<string | null>('connect_account_of', home.shop.id);
  if (p && id) await connectRefresh(p, payDb, id, home.shop.id);
}

/** Shop payouts through Airwallex (REQ-088, migration 0074), only with the Airwallex keys: a payout goes once an Admin approved
 *  it for the shop's verified bank account. With no key the switch goes off, so approved payouts get their hand To do. */
const gp = globalThis as unknown as { __zilPayouts?: AirwallexPayoutsApi | null };
async function sendAirwallexPayouts(): Promise<void> {
  if (gp.__zilPayouts === undefined) {
    const e = process.env;
    gp.__zilPayouts = e.AIRWALLEX_CLIENT_ID && e.AIRWALLEX_API_KEY ? airwallexPayoutsApi({ clientId: e.AIRWALLEX_CLIENT_ID, apiKey: e.AIRWALLEX_API_KEY, env: e.AIRWALLEX_ENV === 'demo' ? 'demo' : 'prod' }) : null;
  }
  if (!gp.__zilPayouts) { await call('payout_awx_no_key'); return; }
  await runAirwallexPayouts(gp.__zilPayouts, payDb, { decrypt: (stored) => decryptField(stored, fieldKeysFromEnv(process.env)) });
}

/** The tick: send every shop payout whose hold has passed (each one once). Production: Airwallex for approved payouts to a
 *  verified bank account, a hand e-Transfer To do for the rest (kit queueManualPayouts); tests: the fake provider (kit runPayouts). */
export async function runShopPayouts(): Promise<{ sent: number; failed: number }> {
  const p = payments();
  if (!p) { try { await sendAirwallexPayouts(); } finally { await queueManualPayouts(payDb); } return { sent: 0, failed: 0 }; }
  const r = await runPayouts(p, payDb, { limit: 20 });
  if (r.failed > 0 && r.sent === 0) throw new Error(`${count(r.failed, 'payout')} failed: ${r.errors[0]?.error ?? ''}`);
  return { sent: r.sent, failed: r.failed };
}

/** A quality check photo for the job's shop (customer id) or for staff (no customer id). */
export async function qcPhotoFile(photoId: string, customerId: string | null): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/.test(photoId)) return new Response('Not found', { status: 404 });
  return serveStored(await call<{ storage_key: string; content_type: string; filename: string } | null>('qc_photo_file', photoId, customerId));
}
