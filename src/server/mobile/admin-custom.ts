import { typedMoney } from '@/lib/typed-money';
import 'server-only';
import type { AdminResult } from '@almash/kit/investor';
import { call, dbMessage } from '../db';
import { env } from '../env';
import type { Staff } from '../session';
import type { InvestorSettings } from '../investors';
import type { Custom, CustomResult } from './custom';

// The Admin pages whose site action is not one door call: the kit's academy setup, self-healing, investor documents and
// the deck calculator. Each runs the same server code the site's form action runs (src/features/learn/actions.ts,
// src/server/actions/heal.ts and investor.ts, the deck page). The database checks the Admin again on every one.
const form = (f: Record<string, string>): FormData => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d; };
const needAdmin = (staff: Staff) => { if (staff.role !== 'admin') throw new Error('This page is for Admin.'); };
const said = (r: AdminResult): CustomResult => { if (!r.ok) throw new Error(r.message); return { message: r.message }; };
const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const ADMIN_CUSTOM: Record<string, Custom> = {
  // /admin/academy: pass mark, section, lesson and question edits (learnSetup)
  async academy_setup(staff, f) {
    needAdmin(staff);
    const [{ learnError, parseAdminChange }, { learn }] = await Promise.all([import('@almash/kit/learn'), import('@/features/learn/server')]);
    const change = parseAdminChange(form(f));
    if (!change) throw new Error('That change was not understood.');
    try { await learn.save(staff.id, change); } catch (e) { throw new Error(learnError(e)); }
    return { message: 'Saved.' };
  },
  // /admin/self-healing: resolve, save as a fix, switch a fix on or off (healResolve, healSaveFix, healToggle)
  async heal_do(staff, f) {
    needAdmin(staff);
    try {
      if (f.what === 'resolve') { await call('heal_resolve', staff.id, { incident: String(f.incident ?? ''), note: String(f.note ?? '') }); return { message: 'Resolved.' }; }
      if (f.what === 'fix') { await call('heal_save_fix', staff.id, { incident: String(f.incident ?? ''), action: String(f.action ?? '') }); return { message: 'Saved to the fix library and resolved.' }; }
      if (f.what === 'toggle') { await call('heal_playbook_toggle', staff.id, { id: String(f.id ?? ''), enabled: f.enabled === 'true' }); return { message: f.enabled === 'true' ? 'Switched on.' : 'Switched off.' }; }
    } catch (e) { throw new Error(dbMessage(e)); }
    throw new Error('That action is not available.');
  },
  // /admin/settings, Emails to you (emailRuleSet)
  async email_rule_set(staff, f) {
    needAdmin(staff);
    try { await call('admin_email_rule_set', staff.id, { template: String(f.template ?? ''), mode: String(f.mode ?? '') || null }); } catch (e) { throw new Error(dbMessage(e)); }
    return { message: 'Saved.' };
  },
  // /admin/company-documents: a file as the document's next version (companyDocumentFile): the same save, size cap (20 MB) and type read from the bytes
  async company_document_add(staff, f, file) {
    needAdmin(staff);
    if (!/^[0-9a-f-]{36}$/.test(String(f.document ?? ''))) throw new Error('That document was not found.');
    return said(await (await import('../company-documents')).companyDocumentAdd(staff, f.document!, String(f.note ?? ''), file?.bytes ?? null));
  },
  // /admin/investors: people and documents (investorSaveInvestor, investorSendLink, investorSaveDocument, investorArchive). A PDF
  // goes to the kit's own save, which keeps the 20 MB cap and reads the type from the bytes.
  async investor_admin(staff, f, file) {
    needAdmin(staff);
    const [{ adminArchive, adminSaveDocument, adminSaveInvestor, adminSendLink }, { investorDeps }] = await Promise.all([import('@almash/kit/investor'), import('../investor')]);
    const d = investorDeps();
    if (f.what === 'person') return said(await adminSaveInvestor(d, staff.id, form(f)));
    if (f.what === 'link') return said(await adminSendLink(d, staff.id, form(f)));
    if (f.what === 'archive') return said(await adminArchive(d, staff.id, form(f)));
    if (f.what === 'document') {
      const doc = form(f);
      if (file) doc.set('file', new File([file.bytes as Uint8Array<ArrayBuffer>], file.name.slice(0, 120)));
      return said(await adminSaveDocument(d, staff.id, doc));
    }
    throw new Error('That action is not available.');
  },
  // /admin/seo: Google's consent screen opens in the phone's browser (never a web view); the site's route keeps the state
  // in a cookie and brings the person back to the site, as it does on a computer
  async gsc_connect(staff) { needAdmin(staff); return { message: 'Google opens in your browser.', url: `${env.origin}/admin/seo/connect` }; },
  // /admin/deck: the return calculator, on the investment agreement's terms (src/features/investors/ReturnsCalculator.tsx)
  async deck_calc(staff, f) {
    needAdmin(staff);
    const [{ computeReturns }, { setting }] = await Promise.all([import('@/features/investors/returns'), import('../settings')]);
    const s = await setting<InvestorSettings>('investors');
    const cents = Math.round(Number(typedMoney(f.amount)) * 100);
    const years = Math.min(10, Math.max(1, Math.round(Number(f.years) || 3)));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(f.date ?? '') ? f.date! : '';
    if (!Number.isFinite(cents) || cents < s.min_cents || cents > 1_000_000_000 || !date) throw new Error(`Give at least ${money(s.min_cents)} and a date.`);
    const mode = f.returns === 'reinvest' ? Infinity : f.returns === 'switch' ? 12 : 0;
    const r = computeReturns({ amountCents: cents, yearlyBps: s.yearly_bps, investmentDate: date, years, lockupMonths: s.lockup_months, paymentDay: s.payment_day, reinvestMonths: mode });
    return { message: `Lockup ends ${r.lockupEndDate}. First payment ${r.firstPaymentDate ?? 'none in this period'}. Paid to you ${money(r.totalPaidCents)}. Invested on ${r.endDate}: ${money(r.finalInvestedCents)}.` };
  }
};
