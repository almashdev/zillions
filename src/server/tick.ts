import 'server-only';
import { dropUnusedClaimPhotos } from './claims';
import { dropUnusedFiles } from './storage';
import { runNotes } from './notes';
import { type Job } from '@almash/kit/platform';
import { tickWithHeal } from '@almash/kit/heal';
import { adminDigest, type DigestLine } from '@almash/kit/email';
import { call, callRows, clearCache } from './db';
import { signDocs } from './sign-docs';
import { sendGiftCards } from './gift-cards';
import { renderEmailJobs, sendGreetings, sendOutbox } from './email';
import { env } from './env';
import { hubPost } from './session';
import { sitemapUrls } from './sitemap';
import { siteData } from './settings';
import { GARMENT_BASE_PRICES } from '@/lib/pricing/matrices';
import { FakeTextGateway, hubGateway, type TextJob } from '@/integrations/hub-text';
import { FakeIndexNow, indexNow, validKey } from '@/integrations/indexnow';
import { gscConfig, syncSearchConsole } from '@/integrations/gsc';
import { runSignedCopies } from './proofs';
import { runGlance } from './glance';
import { runPush } from './push';
import { runShopPayouts } from './fulfilment';
import { BULK_URL, syncSanmar } from '@/integrations/sanmar';
import { submitNextPo } from '@/integrations/sanmar/po';
import { fakeBulkXml, fakeConfig } from '@/integrations/sanmar/fake';
import { runPlans } from './plans';
import { checkStoreDomains, storeDomainPlans } from './stores';
import { checkCardForms } from './airwallex';
import { jobFailed } from './job-failed';
import { watchPayPages } from './pay-watch';

async function exchangeRate(): Promise<void> {
  const r = await fetch('https://open.er-api.com/v6/latest/CAD', { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`rate ${r.status}`);
  const usd = ((await r.json()) as { rates?: { USD?: number } }).rates?.USD;
  if (typeof usd !== 'number' || usd < 0.3 || usd > 1.5) throw new Error('rate out of range');
  await call('currency_rate_set', usd);
  clearCache('settings_public');
}

/** Queued texts go to the hub's gateway, one after another; the hub's answer decides sent, held, failed or try again. */
export const fakeTexts = new FakeTextGateway();
async function sendTexts(): Promise<void> {
  const jobs = await call<TextJob[]>('texts_take', 10);
  if (jobs.length === 0) return;
  const gateway = env.textsFake ? fakeTexts : hubGateway(hubPost);
  for (const j of jobs) {
    const r = await gateway.send(j);
    await call('text_result', j.id, r.state, r.state === 'sent' ? r.hubId : null, r.state === 'sent' ? null : r.error);
  }
}

/** Changed addresses are announced through IndexNow. The key is made with the database (setting seo.indexnow_key). */
export const fakeIndexNow = new FakeIndexNow();
async function announce(): Promise<void> {
  const seo = await call<{ indexnow_on?: boolean; indexnow_key?: string } | null>('setting', 'seo');
  const key = env.indexNowKey ?? seo?.indexnow_key;
  if (seo?.indexnow_on === false || (!env.indexNowFake && !validKey(key))) return;
  const paths = await call<string[]>('indexnow_take', 500);
  if (paths.length === 0) return;
  const origin = (await siteData()).settings.site.origin;
  const r = await (env.indexNowFake ? fakeIndexNow : indexNow(origin, key!)).submit(paths);
  if (!r.ok) throw new Error(`indexnow ${r.status}`);
  await call('indexnow_sent', paths);
}

/** Search Console once a day (the database says when it is due). */
async function searchConsole(): Promise<void> {
  const origin = (await siteData()).settings.site.origin;
  const pages = (await sitemapUrls()).map((u) => u.path);
  const r = await syncSearchConsole({ config: gscConfig({ origin, ...env.google }), fake: env.gscFake, pages,
    db: { begin: (p) => call('gsc_begin', p), finish: (p) => call('gsc_finish', p) } });
  if (r.status === 'error') throw new Error(r.error ?? 'search console');
}

/** SanMar Canada once a day. The feed is large and the tick's call is short, so a due run goes on in the background; its result is recorded by the database (sanmar_finish). */
let sanmarRunning = false;
async function sanmar(): Promise<string> {
  const config = env.sanmarFake ? fakeConfig : env.sanmar.id && env.sanmar.password ? { id: env.sanmar.id, password: env.sanmar.password, url: env.sanmar.url ?? BULK_URL } : null;
  if (!config || sanmarRunning) return config ? 'running' : 'off';
  sanmarRunning = true;
  void syncSanmar({ config, fetchXml: env.sanmarFake ? async () => fakeBulkXml() : undefined }).catch((e) => jobFailed('sanmar', e)).finally(() => { sanmarRunning = false; });
  return 'started';
}

/** Sent blanks orders go to SanMar Canada by API, one a minute (check or live, by the sanmar setting po_mode; off by default). */
async function sanmarOrders(): Promise<string> {
  if (!env.sanmar.id || !env.sanmar.password) return 'off';
  const db = { call: (async (fn: string, ...a: unknown[]) => call(fn as never, ...(a as never[]))) as <T = unknown>(fn: string, ...a: unknown[]) => Promise<T> };
  return submitNextPo({ config: { id: env.sanmar.id, password: env.sanmar.password, url: '' }, db });
}

// The minute tick (kit platform): every outside call and every timed rule runs from here, one after another; one job
// failing never stops the next, and a failure is recorded and emailed to staff once a day (app.job_ran).
export const JOBS: Job[] = [
  { name: 'email_render', every: 1, run: () => renderEmailJobs() },
  { name: 'greetings', every: 1, run: () => sendGreetings() },   // the day of a holiday (0168)
  { name: 'gift_cards', every: 1, run: () => sendGiftCards() },   // paid gift cards whose day has come (0244)
  { name: 'product_news', every: 1, run: () => call('product_news_job') },   // the email an Admin sent off on the New products page, a few people at a time (0243)
  { name: 'product_news_remind', dailyAt: '09:40', run: () => call('product_news_remind') },
  { name: 'outbox', every: 1, run: () => sendOutbox() },
  { name: 'glance', every: 1, run: () => runGlance() },   // the Lock Screen card of a closed app
  { name: 'lead_waves', every: 1, run: () => call('lead_waves') },   // one seller first, then the next, then all (0235)
  { name: 'leads_unassigned', every: 1, run: () => call('leads_unassigned_alert') },
  { name: 'lead_follow', every: 5, run: () => call('lead_follow_job') },   // forms left unfinished (0127), their email and the leads taken and left alone (0212)
  { name: 'lead_calls', every: 5, run: () => call('lead_call_steps') },   // who left only a phone number (0237)
  { name: 'staff_digest', every: 15, run: () => call('staff_digest_job') },   // morning, evening and Monday (0238)
  { name: 'leads_hot', every: 5, run: () => call('leads_hot_alert') },   // a hot lead is on the site now (0212)
  { name: 'etransfers', every: 5, run: () => call('bank_receipt_tick') },   // the bank's emails about e-Transfers: a To do with the likely order (0216)
  { name: 'orders_owed_digest', dailyAt: '09:05', run: () => call('orders_owed_digest') },
  { name: 'orders_owed', dailyAt: '09:15', run: () => call('orders_owed_chase') },
  { name: 'invoices', dailyAt: '09:35', run: () => call('invoices_remind') },   // before and after the due day of an invoice without an order (0250)
  { name: 'expenses_missing', dailyAt: '07:15', run: () => call('expenses_missing_todo') },   // bills and receipts of the month before (0252)
  { name: 'slow_pages', every: 60, run: () => call('slow_pages_job') },   // one To do for a page that opens slowly (0251)
  { name: 'shop_week', dailyAt: '09:20', run: () => call('shop_week_mail') },   // does its work on a Monday
  { name: 'order_again', dailyAt: '10:20', run: () => call('order_again_ask') },
  // open card payments read again: a lost webhook never loses a paid order, and an ended order's form closes
  { name: 'card_forms', every: 1, run: () => checkCardForms() },
  { name: 'orders_unpaid', every: 10, run: () => call('orders_unpaid_remind') },
  { name: 'chat_close', every: 5, run: () => call('job_chat_auto_close') },
  { name: 'notes', every: 60, run: () => runNotes() },
  { name: 'lens', every: 60, run: () => call('lens_housekeeping') },
  { name: 'live_map', every: 60, run: () => call('visit_live_purge') },   // the Live map keeps a visit 8 days (0112)
  { name: 'order_changes', every: 10, run: () => call('order_changes_tick') },   // a change to an order that nobody answers: one reminder, then it ends (0239)
  { name: 'quotes', every: 10, run: () => call('quotes_tick') },
  { name: 'proofs', every: 30, run: () => call('proofs_tick') },
  { name: 'proofs_watch', every: 30, run: () => call('proofs_watch') },   // not approved near the day printing must start (0149)
  { name: 'our_picks', every: 30, run: async () => { await siteData(); await call('our_picks_refresh', GARMENT_BASE_PRICES); return call('kind_watch'); } },   // buy by category (0212)
  { name: 'fulfilment', every: 15, run: () => call('fulfilment_tick') },
  { name: 'shop_payouts', every: 10, run: runShopPayouts },
  { name: 'shop_charges_late', dailyAt: '09:25', run: () => call('shop_charges_late') },
  { name: 'shop_statements', dailyAt: '06:10', run: () => call('shop_statements_run') },
  { name: 'partners', dailyAt: '06:20', run: () => call('partners_tick') },
  { name: 'company_statement', dailyAt: '06:30', run: () => call('statement_draft_job') },
  { name: 'investors', dailyAt: '06:40', run: () => call('investors_job') },
  { name: 'ledger', every: 5, run: () => call('ledger_job') },
  { name: 'rewards', dailyAt: '06:50', run: () => call('rewards_job') },
  { name: 'company_documents', dailyAt: '07:05', run: () => call('company_documents_job') },
  { name: 'notify_digest', every: 30, run: () => call('notify_digest_job') },
  { name: 'staff_idle', dailyAt: '05:10', run: () => call('staff_idle_job') },
  { name: 'academy_nudge', dailyAt: '09:10', run: () => call('academy_nudge_job') },
  { name: 'disputes', every: 60, run: () => call('disputes_tick') },
  { name: 'social', dailyAt: '07:10', run: () => call('social_job') },
  { name: 'store_domains', every: 5, run: () => checkStoreDomains() },
  { name: 'store_domain_plans', every: 5, run: storeDomainPlans },
  { name: 'plans', every: 5, run: runPlans },
  { name: 'signed_copies', every: 1, run: runSignedCopies },
  // print shops (REQ-112): their guided steps, the reminder emails and the To dos that follow them
  { name: 'shop_fees', every: 1, run: () => call('shop_fee_start') },   // a planned fee starts on its day (0245)
  { name: 'shop_resign', dailyAt: '09:30', run: () => call('shop_resign_tick', null) },
  { name: 'shop_documents', dailyAt: '09:35', run: () => call('shop_documents_tick', null) },   // a paper that ends (0246)
  { name: 'meetings', every: 5, run: () => call('meetings_tick') },   // the reminder before a call (0248)
  { name: 'shop_steps', every: 60, run: () => call('shop_steps_tick') },
  // documents to sign (REQ-112): the signed copies and their emails, PDFs of withdrawn ones, and a daily look at the signatures
  { name: 'sign_copies', every: 1, run: () => signDocs.copies() },
  { name: 'sign_files', every: 60, run: () => signDocs.clearFiles() },
  { name: 'sign_chase', dailyAt: '09:50', run: () => signDocs.chase() },   // who has not signed yet: a reminder by itself (0257)
  { name: 'sign_check', dailyAt: '03:45', run: () => signDocs.check() },
  { name: 'texts', every: 1, run: sendTexts },
  { name: 'push', every: 1, run: () => runPush() },
  { name: 'notices_purge', dailyAt: '03:40', run: () => call('customer_notices_purge') },
  { name: 'claim_photos', dailyAt: '03:50', run: () => dropUnusedClaimPhotos() },
  { name: 'unused_files', dailyAt: '03:55', run: () => dropUnusedFiles() },
  ...(env.isProduction ? [{ name: 'pay_pages', dailyAt: '04:10', run: watchPayPages }] : []),   // no script and no header that is not ours where a card is typed
  { name: 'site_watch', every: 5, run: () => call('site_watch') },
  { name: 'ops_watch', every: 5, run: () => call('ops_watch', env.isProduction) },
  { name: 'indexnow', every: 10, run: announce },
  { name: 'search_console', every: 30, run: searchConsole },
  { name: 'sanmar', every: 30, run: sanmar },
  { name: 'sanmar_orders', every: 1, run: sanmarOrders },
  { name: 'exchange_rate', every: 60, run: exchangeRate },
  { name: 'daily', dailyAt: '03:30', run: () => call('daily_purge') },
  // reference platform release 50 port (0064): crash To dos with no report for 24 hours close; the Admins' daily email from 07:00
  { name: 'crash_sweep', every: 60, run: () => call('crash_todos_sweep') },
  { name: 'admin_digest', every: 15, run: () => sendAdminDigests() },
  { name: 'reply_watch', every: 1, run: () => call('reply_watch') },
  { name: 'chat_hold', every: 5, run: () => call('chat_hold') },   // a chat nobody answered for two hours (0180)
  { name: 'jobs_watch', every: 15, run: () => call('jobs_watch', JOBS.filter((j) => j.name !== 'jobs_watch').map((j) => ({ name: j.name, minutes: staleAfter(j) }))) }
];
/** The longest a job may stay away: a daily one 25 hours (a missed minute is made up an hour later), another one three times its own pace and at least 45 minutes. */
export const staleAfter = (j: Pick<Job, 'every' | 'dailyAt'>): number => (j.dailyAt ? 25 * 60 : Math.max(3 * (j.every ?? 1), 45));

/** The Admin's daily email (kit sql/admin-email-quiet.sql.tmpl): one per Admin with lines waiting, from 07:00 Toronto. */
export async function sendAdminDigests(): Promise<number> {
  const due = await callRows<{ staff_id: string; email: string; name: string; lines: DigestLine[] }>('admin_digest_due');
  let bad: unknown = null;
  for (const d of due) {
    const m = adminDigest(d.lines, '/admin');
    // one Admin's failure never stops the others (the dedupe key keeps a retry to one email)
    await call('admin_digest_queue', d.staff_id, d.email, { first_name: (d.name ?? '').split(' ')[0], items: m.items, count: d.lines.length }, m.ids).catch((e: unknown) => { bad = e; });
  }
  if (bad) throw bad;
  return due.length;
}

export async function runTick(now = new Date(), only?: string) {
  const jobs = (only ? JOBS.filter((j) => j.name === only).map((j) => ({ ...j, every: 1, dailyAt: undefined })) : JOBS);
  // self-healing (0064): each result is reported, a job a fix asked for runs again once, then the engine runs
  const out = await tickWithHeal(jobs, {
    report: (r) => call<string[]>('heal_tick_report', r.map((x) => ({ name: x.name, ok: x.ok, error: x.error }))),
    heal: () => call('job_heal')
  }, now, -300, 'zillions');
  for (const r of out) await call('job_ran', r.name, r.ok, r.ms, r.error ?? null).catch(() => {});
  return out;
}
