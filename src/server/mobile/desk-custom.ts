import 'server-only';
import { staffAction } from '@almash/kit/chat';
import { readStaffPath } from '@/features/mobile/contract';
import { REMOVAL } from '@/features/customers/page-data';
import { call } from '../db';
import { door, type Staff } from '../session';
import type { Custom, CustomResult } from './custom';
import { once } from '../uploads';
import { typedMoney } from '@/lib/typed-money';

// The staff desks whose site action is a form read first, a server action or a file: each runs the same server code the
// site's page runs (src/server/staff-cores.ts, src/features/learn/actions.ts, src/server/chat.ts, src/server/proofs.ts,
// the bug report page). The database checks the role again on every one; nothing here is a second copy of a rule.
const form = (f: Record<string, string>): FormData => { const d = new FormData(); for (const [k, v] of Object.entries(f)) d.set(k, v); return d; };
const said = (r: { ok: boolean; message: string }): CustomResult => { if (!r.ok) throw new Error(r.message); return { message: r.message }; };
const UUID = /^[0-9a-f-]{36}$/;
const needAdmin = (staff: Staff) => { if (staff.role !== 'admin') throw new Error('This page is for Admin.'); };

const documentAct = async (staff: Staff, what: 'remind' | 'withdraw', f: Record<string, string>): Promise<CustomResult> => {
  if (!UUID.test(String(f.id ?? ''))) throw new Error('That document was not found.');
  const d = await (await import('../sign-docs')).signDocs.act(staff, f.id!, { what, signer: f.signer, note: f.note });
  if (!d.ok) throw new Error(d.message);
  if (d.lost?.length) throw new Error(`Saved, but the email to ${d.lost.join(' and ')} did not go out. Check the address.`);
  return { message: what === 'remind' ? 'Reminder sent.' : 'Withdrawn. Its links do not work any more.' };
};

export const DESK_CUSTOM: Record<string, Custom> = {
  // A search form that is only a new address (the accounting period): the app opens the same page with the query.
  async go_search(_staff, f) {
    const { path, ...rest } = f;
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(rest)) if (v) q.set(k, v);
    const address = `${String(path ?? '')}${q.size ? `?${q}` : ''}`;
    if (!readStaffPath(address)) throw new Error('That page is not available in the app this way.');
    return { message: 'Showing.', path: address };
  },
  // /staff/agents and /admin/agents (agentsDo): the database checks who may ask, switch and write instructions
  async agents_do(staff, f) {
    const [{ deskAction }, { agentDo, agentMessage }] = await Promise.all([import('@almash/kit/agents'), import('../agents')]);
    const a = deskAction(form(f));
    if (!a) throw new Error('That action is not available.');
    try { return { message: await agentDo(staff.id, a) }; } catch (e) { throw new Error(agentMessage(e)); }
  },
  // /staff/chat (api/staff/chat route: the kit's staffAction on the chat_* database functions, which check Admin, Sales, Support)
  async chat_do(staff, f) {
    const r = await staffAction((await import('../chat')).staffChatDb, staff.id, { action: String(f.action ?? ''), id: String(f.id ?? ''), body: String(f.body ?? '') });
    if (r.ok === false) throw new Error(r.error === 'action' ? 'That action is not available.' : String(r.error ?? 'That did not work. Try again.'));
    return { message: 'Done.' };
  },
  // /staff/inbox (api/staff/inbox route: the same inboxAction; the database checks Admin, Sales, Support and the lead)
  async inbox_do(staff, f) {
    const { staffInbox } = await import('../inbox'), r = await staffInbox(staff, f);
    if (!r.ok) throw new Error(String(r.error ?? 'That did not work. Try again.'));
    const c = (r.data as { c?: string } | undefined)?.c ?? f.c;   // linking gives the conversation another address
    return { message: f.action === 'email' || f.do === 'reply' ? 'Sent.' : 'Done.', ...(c ? { path: `/staff/inbox?c=${encodeURIComponent(c)}` } : {}) };
  },
  // /staff/documents/[id], a reminder and a withdrawal: the email goes out with the change, and staff read at once when it cannot
  async sign_remind(staff, f) { return documentAct(staff, 'remind', f); },
  async sign_withdraw(staff, f) { return documentAct(staff, 'withdraw', f); },
  // /staff/bug-reports, Triage (the page's own server action: Admin only)
  async bug_report_update(staff, f) {
    needAdmin(staff);
    if (!UUID.test(String(f.id ?? ''))) throw new Error('That report was not found.');
    await call('bug_report_update', staff.id, { id: f.id, status: String(f.status ?? ''), note: String(f.note ?? ''), fixed_in: String(f.fixed_in ?? '') });
    return { message: 'Saved.' };
  },
  // /staff/academy/[slug], a lesson read (learnSeen)
  async academy_seen(staff, f) {
    const [{ learnError }, { learn }] = await Promise.all([import('@almash/kit/learn'), import('@/features/learn/server')]);
    try { await learn.seen(staff.id, String(f.lesson ?? '')); } catch (e) { throw new Error(learnError(e)); }
    return { message: 'Marked as read.' };
  },
  // /staff/academy/[slug], the quiz (learnQuiz)
  async academy_quiz(staff, f) {
    const [{ learnError, parseQuiz }, { learn }] = await Promise.all([import('@almash/kit/learn'), import('@/features/learn/server')]);
    const q = parseQuiz(form(f));
    if (!q) throw new Error('Answer every question, then send your answers.');
    try {
      const r = await learn.attempt(staff.id, q.slug, q.answers);
      return { message: `${r.correct} of ${r.total} right. ${r.passed ? 'Passed.' : 'Not passed yet. Read the lessons again and try once more.'}` };
    } catch (e) { throw new Error(learnError(e)); }
  },
  // the staff-cores forms (partner, print shop, investor, investment agreement, company model, channel key): the site's form actions call the same cores
  async partner_form(staff, f) { return said(await (await import('../staff-cores')).partnerSaveCore(staff, form(f))); },
  // /staff/customers/[id], an account its owner asked to delete: that page is gone afterwards
  async customer_remove(staff, f) { await door(staff, 'staff_do', 'customer_remove', { id: String(f.id ?? '') }); return { message: REMOVAL.done, path: '/staff/customers' }; },
  // /staff/print-shops, a new shop and its profile: a new one opens on its own page
  async print_shop_form(staff, f) {
    const r = await (await import('../staff-cores')).printShopSaveCore(staff, form(f));
    return { ...said(r), ...(f.id || !r.id ? {} : { path: `/staff/print-shops/${r.id}` }) };
  },
  async investor_form(staff, f) { return said(await (await import('../staff-cores')).investorSaveCore(staff, form(f))); },
  async investment_send(staff, f) { return said(await (await import('../staff-cores')).investmentSendCore(staff, form(f))); },
  async model_form(staff, f) { return said(await (await import('../staff-cores')).modelSaveCore(staff, form(f))); },
  // the key is shown once: it goes back in the answer, never into a log
  async channel_key_form(staff, f) {
    const r = await (await import('../staff-cores')).channelKeyMakeCore(staff, form(f));
    if (!r.ok) throw new Error(r.message);
    return { message: `Key made. Copy it now, it is shown only once: ${r.key}` };
  },
  // /staff/money, the card provider's payout file (the site: file-forms.ts): the same 10 MB cap
  async payout_file_import(staff, _f, file) {
    if (!file) throw new Error('Choose the payout report file (CSV) first.');
    if (file.bytes.length > 10_000_000) throw new Error('The file is larger than 10 MB. Download one month at a time.');
    return said(await (await import('../staff-cores')).payoutImportCore(staff, file.name, new TextDecoder().decode(file.bytes)));
  },
  // /staff/money, an expense with its receipt and a receipt added later (the site: file-forms.ts): what the file is comes from its bytes
  async expense_add(staff, f, file) {
    const { attachReceipt, MAX_RECEIPT_BYTES } = await import('../receipts');
    if (file && (file.bytes.length > MAX_RECEIPT_BYTES || !(await import('../company-documents')).sniffPaper(file.bytes))) throw new Error(file.bytes.length > MAX_RECEIPT_BYTES ? 'The receipt is larger than 15 MB. Take a smaller photo.' : 'The receipt must be a PDF, PNG or JPEG file.');
    const e = await door<{ id: string }>(staff, 'staff_do', 'expense_add', { ...f, amount: typedMoney(f.amount), tax: typedMoney(f.tax) });
    if (!file) return { message: 'Added.' };
    const r = await attachReceipt(staff, e.id, file.bytes);
    return { message: r.ok ? 'Added with its receipt.' : `The expense is added, but not its receipt. ${r.message}` };
  },
  async expense_receipt(staff, f, file) {
    if (!file) throw new Error('Choose the receipt first: a PDF, PNG or JPEG file.');
    return said(await (await import('../receipts')).attachReceipt(staff, String(f.id ?? ''), file.bytes));
  },
  // /staff/invoices/new and the draft on /staff/invoices/[id] (invoiceSave), then a copy or a draft thrown away (invoiceMove): the page it made opens
  async invoice_save(staff, f) { const r = await (await import('../invoices')).saveInvoice(staff, f); return { message: r.message, path: `/staff/invoices/${r.id}` }; },
  async invoice_move(staff, f) {
    const r = await door<{ message: string; url?: string }>(staff, 'staff_do', 'invoice_act', { id: String(f.id ?? ''), do: f.do === 'discard' ? 'discard' : 'copy' });
    return { message: r.message, path: r.url ?? '/staff/invoices' };
  },
  // /staff/orders/[id], send a proof (api/staff/proof): the file type is read from its bytes and the key is built by the server (saveProof)
  async proof_upload(staff, f, file) {
    const order = String(f.order_id ?? '');
    if (!UUID.test(order)) throw new Error('That order does not exist.');
    if (!file) throw new Error('Choose the proof file.');
    const r = await once<{ ok: true; version: number }>(staff.id, 'proof', file.key ?? null, async () => {
      const p = await (await import('../proofs')).sendProof(staff, order, file.bytes, String(f.file_name || file.name).slice(0, 120), String(f.note ?? '').slice(0, 1000));
      return p.ok ? { ok: true, version: p.version } : { ok: false, message: p.message, status: 422 };
    });
    if (!r.ok) throw Object.assign(new Error(r.message), { status: r.status });
    return { message: `Proof ${r.version} is on its way to the customer.` };
  }
};
