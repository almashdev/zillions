import 'server-only';
import { FakeSender, runOutbox, sesConfig, sesSender, type OutboxRow, type Senders } from '@almash/kit/email';
import { call } from './db';
import { env } from './env';
import { setting } from './settings';
import { layout, storeBrand, type Sender, type StoreBrand } from '../../emails/theme';
import { TEMPLATES, together } from '../../emails/templates';
import type { NewProduct } from '@/lib/product-news';
import { calendarFile, type CalendarEntry } from '@/lib/calendar';
import { runGreetings, type GreetingRow } from '@almash/kit/greetings/model';

interface EmailSetting { from_name: string; from_address: string; reply_to: string; staff_address: string; daily_cap: number; footer_address: string }
interface Job { id: string; template: string; to: string; vars: Record<string, unknown>; category: 'transactional' | 'marketing' | 'staff' }

/** fresh: the sender and the mailing address as they are now, not up to a minute old. */
async function sender(fresh = false): Promise<Sender & { cap: number }> {
  const [e, site] = await Promise.all([fresh ? call<EmailSetting>('setting', 'email') : setting<EmailSetting>('email'), setting<{ origin: string; support_email: string }>('site')]);
  return { origin: env.isProduction ? site.origin : env.origin, fromName: e.from_name, fromAddress: e.from_address, replyTo: e.reply_to, footerAddress: e.footer_address, supportEmail: site.support_email, cap: e.daily_cap };
}

/** Render one email now and put it in the outbox (used where the link must not sit in a job row, such as sign-in). */
export async function queueEmail(template: string, to: string, vars: Record<string, unknown>, store?: StoreBrand | null): Promise<void> {
  // only the brand goes in the job row (it names the sender); the link itself stays out of the database
  const id = await call<string | null>('email_enqueue', template, to, store ? { _brand: store } : {}, TEMPLATES[template]?.category ?? 'transactional', null);
  if (!id) return;
  const s = await sender();
  const r = together(template, layout(TEMPLATES[template]!.build(vars, { origin: store?.origin ?? s.origin }), s, null, store));
  await call('email_job_done', id, r.subject, r.html, r.text, null, null);
}

const unsubscribeLink = async (s: Sender, to: string): Promise<string> => `${s.origin}/unsubscribe?t=${await call<string>('unsubscribe_token', to)}`;

/** Tick job: the greeting of today's holiday (kit greetings, 0168). The database says how many may go now: none while the mailing
 *  address is not a full one, and never so many that the day's emails about orders would have to wait. The start runs every minute
 *  whatever it says: it also takes a greeting that was held back out of the outbox once its day is over. */
export async function sendGreetings(): Promise<unknown> {
  await call('greeting_start');
  const room = await call<number>('greeting_room');
  if (room <= 0) return 'nothing may go out now';
  const s = await sender(true), t = TEMPLATES.holiday_greeting!;
  return runGreetings({
    open: async () => {},   // done above
    next: (n) => call<GreetingRow[]>('greeting_next', n),
    queue: async (row) => {
      const unsub = await unsubscribeLink(s, row.email), tok = await call<string | null>('notify_link_token', 'holiday_greeting', row.email);
      const m = layout(t.build({ ...row }, s), s, unsub, null, tok ? `${s.origin}/notifications/${tok}` : null);
      return call<boolean>('greeting_queue', row.run_id, row.email, m.subject, m.html, m.text, unsub);
    }
  }, room);
}

/** The New products email as a customer gets it, for the Admin to read before pressing Send (0243). Nothing is queued. */
export async function previewNews(products: NewProduct[], intro: string) {
  const s = await sender(true);
  return layout(TEMPLATES.customer_new_products!.build({ products: products as unknown as Record<string, unknown>[], intro }, s), s, `${s.origin}/unsubscribe`, null, `${s.origin}/notifications`);
}

/** The gift card email, written at once: its code never waits in a job row (app.gift_card_deliver, 0244). */
export async function renderGiftCard(vars: Record<string, unknown>) {
  const s = await sender();
  return layout(TEMPLATES.customer_gift_card!.build(vars, s), s);
}

/** One of the emails of a document to sign, written and queued in one step: the link opens the document, so it never waits in a job row
 *  and the outbox forgets it once it is sent (app.sign_tell). False when the address bounced or complained. */
export async function queueDocumentEmail(template: string, to: string, vars: Record<string, unknown>, dedupe: string, doc: { id?: string; number?: string; title?: string }): Promise<boolean> {
  const s = await sender(), r = layout(TEMPLATES[template]!.build(vars, { origin: s.origin }), s);
  return call<boolean>('sign_tell', template, to, r.subject, r.html, r.text, dedupe, doc);
}

/** Tick job: render waiting jobs in the Zillions theme and move them to the outbox. */
export async function renderEmailJobs(): Promise<number> {
  const jobs = await call<Job[]>('email_jobs_take', 25);
  if (jobs.length === 0) return 0;
  const s = await sender();
  for (const j of jobs) {
    const t = TEMPLATES[j.template];
    if (!t) { await call('email_job_done', j.id, null, null, null, null, `unknown template ${j.template}`); continue; }
    try {
      let unsub: string | null = null;
      if (t.category === 'marketing') {
        // an email to a print shop we would like to work with rests on the address it publishes (0247), not on a news consent
        if (!(await call<boolean>(j.template === 'shop_recruit' ? 'prospect_may' : 'may_market_email', j.to))) { await call('email_job_done', j.id, null, null, null, null, 'no marketing consent'); continue; }
        unsub = await unsubscribeLink(s, j.to);
      }
      // a print shop store's customer email: in the store's brand, its links on the store's own address
      const store = t.category === 'staff' ? null : storeBrand(j.vars._brand);
      // every email to a customer, print shop, partner, investor or staff member carries the link to their own choices
      const tok = ['account_sign_in_link', 'shop_recruit'].includes(j.template) ? null : await call<string | null>('notify_link_token', j.template, typeof j.vars._test_for === 'string' ? j.vars._test_for : j.to).catch(() => null);
      const r = together(j.template, layout(t.build(j.vars, { origin: store?.origin ?? s.origin }), s, unsub, store, tok ? `${store?.origin ?? s.origin}/notifications/${tok}` : null));
      // a test print shop's notice comes to the test inbox, marked with who it was for
      const testFor = typeof j.vars._test_for === 'string' ? j.vars._test_for : null;
      await call('email_job_done', j.id, testFor ? `Test copy for ${testFor}: ${r.subject}` : r.subject, r.html, r.text, unsub, null);
    } catch (e) { await call('email_job_done', j.id, null, null, null, null, e instanceof Error ? e.name : 'render error'); }
  }
  return jobs.length;
}

export const fakeMail = new FakeSender();

/** Minutes that Toronto is from UTC at a moment: -300 in winter, -240 in summer. */
export const torontoOffset = (at: number): number => Math.round((Date.parse(`${new Date(at).toLocaleString('sv-SE', { timeZone: 'America/Toronto' }).replace(' ', 'T')}Z`) - at) / 60_000);

const AUTO_REPLY = 'customer_message_received';
/** The same sender, with the header that says no person wrote this. */
export const autoReplied = (to: NonNullable<Senders['ses']>): NonNullable<Senders['ses']> => ({ send: (m) => to.send({ ...m, headers: { ...m.headers, 'Auto-Submitted': 'auto-replied' } }) });

/** The same sender, with the calendar entry of a call as a file (0248). */
export const withCalendar = (to: NonNullable<Senders['ses']>, entry: CalendarEntry, organizer: { name: string; email: string }): NonNullable<Senders['ses']> => ({ send: (m) => to.send({ ...m, attachments: [...(m.attachments ?? []), calendarFile(entry, organizer, m.to)] }) });

/** Tick job: send due outbox rows. Every category goes through Amazon SES (kit 0.3.0, owner Dec 5 2026: no Resend). */
export async function sendOutbox(): Promise<number> {
  await call('outbox_drop_late');
  const due = await call<{ rows: Array<OutboxRow & { fromName?: string | null; replyTo?: string | null; template?: string | null; calendar?: CalendarEntry | null }>; suppressed: string[]; unsubscribed: string[]; ses_today: number }>('outbox_due', 50);
  if (due.rows.length === 0) return 0;
  const s = await sender();
  const ses = sesConfig((k) => process.env[k]);
  const senders: Senders = env.emailFake ? { ses: fakeMail } : { ses: ses ? sesSender(ses) : undefined };
  // a reply no person wrote says so in its header, so that no machine answers it (RFC 3834)
  // one run per sender name: a print shop store's email is from the store's name (same verified address), replies go to the store
  const groups = new Map<string, typeof due.rows>();
  for (const r of due.rows) { const k = `${r.calendar ? r.id : r.template === AUTO_REPLY ? 'auto' : ''}>${(r.fromName ?? '').replace(/[<>"\r\n]/g, '').trim()}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const out = [];
  let sesUsed = due.ses_today;
  for (const [key, rows] of groups) {
    const [auto, name] = key.split('>') as [string, string];
    const entry = rows[0]?.calendar, ses1 = senders.ses && entry ? withCalendar(senders.ses, entry, { name: s.fromName, email: s.fromAddress }) : senders.ses;
    const res = await runOutbox(rows.map((r) => ({ id: r.id, to: r.to, subject: r.subject, html: r.html, text: r.text, category: r.category, attempts: r.attempts, unsubscribeUrl: r.unsubscribeUrl, replyTo: r.replyTo || s.replyTo })), `${name || s.fromName} <${s.fromAddress}>`, { ses: ses1 && auto === 'auto' ? autoReplied(ses1) : ses1 }, {
      now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed), sesUsedToday: sesUsed, sesDailyCap: s.cap, sesEnabled: true,
      quiet: { from: 21, until: 8, offsetMinutes: torontoOffset(Date.now()) }   // hours, not minutes: minutes held every marketing email for good
    });
    for (const o of res) if (o.status === 'sent') sesUsed++;
    out.push(...res);
  }
  for (const o of out) {
    if (o.status === 'sent') await call('outbox_result', o.id, 'sent', o.provider, o.messageId, null, null);
    else if (o.status === 'retry') await call('outbox_result', o.id, 'retry', null, null, o.error, new Date(o.retryAt));
    else if (o.status === 'failed') await call('outbox_result', o.id, 'failed', null, null, o.error, null);
    else if (o.status === 'suppressed') await call('outbox_result', o.id, 'suppressed', null, null, 'address is suppressed', null);
  }
  return out.filter((o) => o.status === 'sent').length;
}
