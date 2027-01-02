import { typedMoney } from '@/lib/typed-money';
import 'server-only';
import { requestHubCall } from '@almash/kit/comms';
import { passMailOn } from '@almash/kit/mail-in/aside';
import { call } from '../db';
import { hubCfg } from '../calls';
import { door, type Staff } from '../session';
import { onlyLook } from '../staff-allowed';
import { quotePayload, SAVED, savedAs } from '../quote-payload';
import { checkCardForms } from '../airwallex';
import { ADMIN_CUSTOM } from './admin-custom';
import { DESK_CUSTOM } from './desk-custom';
import { previewNews } from '../email';
import { newsPeople, type ProductNews } from '@/lib/product-news';
import { staffChange } from '../order-change';
import { env } from '../env';
import { catalogueImport, customersImport } from '../csv-imports';

// Staff actions that are not one door call on the site: the same server code the site's own forms run, reached from the
// app. A handler answers the words to show, and where to go next (path) or what to open (url, the shared phone line).
export interface CustomResult { message: string; path?: string; url?: string; look?: true }
/** `key` comes with a file the app sent in the background: tried again, it is saved once. */
export interface PickedFile { name: string; bytes: Uint8Array; key?: string | null }
export type Custom = (staff: Staff, f: Record<string, string>, file?: PickedFile | null) => Promise<CustomResult>;

const toCents = (v: string) => Math.round(Number(typedMoney(v)) * 100);

export const CUSTOM: Record<string, Custom> = {
  ...ADMIN_CUSTOM,
  ...DESK_CUSTOM,
  // the Admin's CSV files: customers and a provider's catalogue (the same code as the site's two forms; the door checks the Admin)
  async customers_import(staff, f, file) { return { message: await customersImport(staff, { bytes: file?.bytes, rows: f.rows }) }; },
  async skus_import(staff, f, file) { return { message: await catalogueImport(staff, { provider_id: String(f.provider_id ?? ''), replace: f.replace === 'on', bytes: file?.bytes, rows: f.rows }) }; },
  // QuoteForm: lines typed in dollars become the cents the door reads (src/features/quotes/QuoteForm.tsx, src/server/quote-payload.ts)
  async quote_save(staff, f) {
    let rows: Array<Record<string, string>> = [];
    try { rows = JSON.parse(f.lines || '[]') as typeof rows; } catch { throw new Error('The lines could not be read. Try again.'); }
    const lines = rows.map((l) => ({ description: String(l.description ?? ''), print_method: String(l.print_method ?? 'screen_print'), quantity: String(l.quantity ?? '').trim(), unit_cents: String(toCents(l.unit || '0') || 0), setup_cents: String(toCents(l.setup || '0') || 0), ...('was' in l || f.tell ? { was: String(l.was ?? '') } : {}) }));
    const q = quotePayload((k) => (k === 'lines' ? JSON.stringify(lines) : f[k]));
    if (!q.ok) throw new Error(q.message);
    const r = await door<{ id: string; message?: string; version?: number; order_id?: string | null }>(staff, 'staff_do', 'quote_save', q.p);
    if (r.order_id) await checkCardForms(r.order_id).catch(() => {});   // a card form of the old amount closes at once
    return { message: SAVED[savedAs(r, q.p.tell !== 'off')], path: `/staff/quotes/${r.id}` };
  },
  // a change to a confirmed order: its lines are priced on the server first (the site's form does the same, src/server/staff-actions.ts)
  async order_change(staff, f) { const r = await staffChange(staff, f); return { message: r.message, ...onlyLook(r) }; },
  // View as: the website opens the account read only in its own tab; the app opens that form in the browser
  async view_as(staff, f) {
    if (staff.role !== 'admin' || !/^[0-9a-f-]{36}$/.test(String(f.id ?? ''))) throw new Error('This is for administrators.');
    return { message: 'The website opens this page. Press View as there.', url: `${env.origin}/staff/customers/${f.id}#view-as` };
  },
  // New products: the page's boxes arrive one by one; "Show me the email first" answers its words and changes nothing
  async product_news(staff, f) {
    const ids = Object.keys(f).filter((k) => k.startsWith('p_') && ['on', 'true'].includes(f[k]!)).map((k) => k.slice(2));
    if (f.do !== 'look') return { message: (await door<{ message: string }>(staff, 'admin_do', 'product_news', { do: f.do, ids: ids.join(','), intro: f.intro ?? '' })).message };
    const d = await door<ProductNews>(staff, 'admin_read', 'product_news'), picked = d.ready.filter((x) => ids.includes(x.id));
    if (picked.length === 0) throw new Error('Choose at least one product.');
    const m = await previewNews(picked, f.intro ?? '');
    return { message: `${newsPeople(d)} This is the email:\n\n${m.subject}\n\n${m.text}`, look: true };
  },
  // /staff/notifications (saveNotify as staff)
  async staff_notify_save(staff, f) { await call('staff_notify', staff.id, f); return { message: 'Saved.' }; },
  // /staff/agreement (signStaffAgreement)
  async staff_agreement_sign(staff, f) {
    if (f.agree !== 'on') throw new Error('Tick the box to say you have read it.');
    await call('staff_agreement_sign', staff.id, String(f.name ?? ''));
    return { message: 'Signed. A copy is on its way to your email.' };
  },
  // the terms pop-up (acceptTerms as staff)
  async staff_terms_accept(staff, f) {
    const version = Number(f.version);
    if (!Number.isInteger(version) || version < 1) throw new Error('Those terms were not found.');
    await call('staff_terms', staff.id, { version });
    return { message: 'Thank you.' };
  },
  // an email that was set aside is from a customer (0237, kit mail-in)
  async mail_customer(staff, f) { return { message: 'It is a lead now and waits for an answer.', path: `/staff/leads/${await passMailOn((p) => door(staff, 'staff_do', 'mail_customer', p), String(f.id ?? ''))}` }; },
  // CallButton / callLead: the call is placed in the hub's browser phone from the shared number, never the person's own
  async lead_call(staff, f) {
    const of = ['customer', 'order', 'id'].find((k) => f[k]) ?? 'id';
    const t = (await door(staff, 'staff_read', 'lead_call', { [of]: String(f[of] ?? '') })) as { phone: string; name: string | null; about: { kind: string; id: string } };
    const r = await requestHubCall(hubCfg(), { to: t.phone, staffId: staff.id, about: t.about, name: t.name });
    if (!r.ok) throw new Error(r.message);
    return { message: 'The call is ready on the shared line.', url: r.url };
  }
};
