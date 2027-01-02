import 'server-only';
import { count } from '@/lib/count';
import { isoDay } from '@almash/kit/time';
import { phoneHidden } from '@/features/staff/leads';
import { dbMessage } from './db';
import { env } from './env';
import { door, type Staff } from './session';
import { files, ownFile, serveStored } from './storage';
import { receiptWord } from '@/features/money/expenses';

// Every file a staff page can download, in one place: the site's routes (src/app/staff/**/route.ts, src/app/admin/**) and the
// native app's GET /api/m/v1/staff/file both call these, so the bytes, the role checks and the refusals are the same.
// The caller has already found the signed-in person (a cookie on the site, the bearer token in the app); the database checks the role again.
export type Q = Readonly<Record<string, string | undefined>>;
export type StaffFile = (staff: Staff, q: Q) => Promise<Response>;

const UUID = /^[0-9a-f-]{36}$/;
const notFound = () => new Response('Not found', { status: 404 });
const finance = (staff: Staff) => ['admin', 'finance'].includes(staff.role);
type StoredRef = { storage_key: string; content_type: string; filename: string } | null;

// A cell that starts like a formula is written as text.
const cell = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(t) && typeof v !== 'number' ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
const dollars = (c: number) => (c / 100).toFixed(2);
const usd = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The month's statement or its expenses as CSV, for the bookkeeper. Finance and Admin. */
const moneyExport: StaffFile = async (staff, q) => {
  if (!finance(staff)) return notFound();
  const month = /^\d{4}-\d{2}-01$/.test(q.month ?? '') ? q.month! : null;
  if (!month) return new Response('Choose a month', { status: 400 });
  const d = await door<import('@/app/staff/money/page').MoneyView>(staff, 'staff_read', 'money', { month });
  const expenses = q.what === 'expenses';
  const rows = expenses
    ? [['date', 'account', 'category', 'paid_to', 'note', 'amount', 'gst_hst_inside', 'paid_by', 'paid_back_on', 'receipt'].join(','), ...d.expenses.map((e) => [cell(e.spent_on), cell(e.gl), cell(e.category), cell(e.vendor), cell(e.note), dollars(e.amount_cents), dollars(e.tax_cents), cell(e.paid_by ?? 'Company'), e.repaid_on ?? '', receiptWord(e)].join(','))]
    : [['account', 'line', 'items', 'in', 'out', 'tax_inside'].join(','), ...d.statement.lines.map((l) => [l.gl, cell(l.label), l.count, l.side === 'in' ? dollars(l.cents) : '', l.side === 'out' ? dollars(l.cents) : '', l.side === 'tax' ? dollars(l.cents) : ''].join(','))];
  return new Response(rows.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="zillions-${expenses ? 'expenses' : 'statement'}-${month.slice(0, 7)}.csv"`, 'cache-control': 'private, no-store' } });
};

/** The month's company statement as a PDF, by ledger account, with its state (so far, draft or final) and the checks. */
const moneyPdf: StaffFile = async (staff, q) => {
  if (!finance(staff)) return notFound();
  const month = q.month ?? '';
  if (!/^\d{4}-\d{2}-01$/.test(month)) return new Response('Choose a month', { status: 400 });
  const [{ textPdf }, { longMonth }] = await Promise.all([import('@/lib/pdf'), import('@/lib/clock')]);
  const d = await door<import('@/app/staff/money/page').MoneyView>(staff, 'staff_read', 'money', { month });
  const s = d.statement, r = d.reconcile;
  const body = [`Company statement for ${longMonth(month)} (${d.status === 'live' ? 'so far' : d.status})`, '',
    ...s.lines.map((l) => `${l.gl}  ${l.label}: ${l.side === 'in' ? 'in' : l.side === 'out' ? 'out' : 'inside the money in'} ${usd(l.cents)} (${count(l.count, 'item')})`), '',
    `Money in: ${usd(s.in_cents)}`, `Money out: ${usd(s.out_cents)}`, `Net: ${usd(s.in_cents - s.out_cents)}`, `Sales tax inside the money in: ${usd(s.tax_cents)}`, '',
    `Checks: ${count(r.orders_checked, 'order')} paid; ${r.order_mismatches.length} ${r.order_mismatches.length === 1 ? 'does' : 'do'} not tie to their payments; ${count(r.unlinked_payments, 'provider payment')} without an order; ${count(r.failed_payouts, 'failed print shop payout')}.`, '',
    'Cash for the month, not profit.'].join('\n');
  const pdf = textPdf(`Zillions statement ${month.slice(0, 7)}`, body, ['Zillions, custom merch (zillions.ink)', `Printed ${isoDay()}`]);
  return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-statement-${month.slice(0, 7)}.pdf"`, 'cache-control': 'private, no-store' } });
};

/** The company model as an Excel workbook: the same run as Money > Model. */
const modelExcel: StaffFile = async (staff) => {
  if (!finance(staff)) return notFound();
  const [{ readInputs, runModel }, { modelWorkbook }, { XLSX_TYPE }] = await Promise.all([import('@/features/investors/model'), import('@/features/investors/workbook'), import('@/lib/xlsx')]);
  const d = await door<import('./investors').ModelData>(staff, 'staff_read', 'finance_model', {});
  const inputs = readInputs(d.inputs), now = new Date();
  const bytes = modelWorkbook(runModel(d.actuals, inputs, d.investors), inputs, now);
  return new Response(new Uint8Array(bytes), { headers: { 'content-type': XLSX_TYPE, 'content-disposition': `attachment; filename="zillions-model-${isoDay(now)}.xlsx"`, 'cache-control': 'private, no-store' } });
};

type LedgerTable = import('@/features/money/ledger').LedgerTable;
async function ledgerPdf(title: string, sub: string, tables: LedgerTable[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica); const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(title);
  const W = 792, H = 612, M = 36, size = 8, lh = 12;  // letter, landscape
  const clean = (v: string) => v.replace(/[^\x20-\x7E]/g, '');
  let page = doc.addPage([W, H]); let y = H - M;
  const line = (cells: string[], f: typeof font, widths: number[]) => {
    if (y < M + lh) { page = doc.addPage([W, H]); y = H - M; }
    let x = M;
    cells.forEach((c, i) => { const w = widths[i] ?? 60; let s = clean(c); while (s && f.widthOfTextAtSize(s, size) > w - 4) s = s.slice(0, -1); page.drawText(s, { x, y, size, font: f }); x += w; });
    y -= lh;
  };
  page.drawText(clean(title), { x: M, y, size: 14, font: bold }); y -= 18;
  page.drawText(clean(sub), { x: M, y, size: 9, font, color: rgb(0.35, 0.35, 0.35) }); y -= 22;
  for (const t of tables) {
    const rest = (W - 2 * M - 70) / Math.max(t.head.length - 1, 1);
    const w = t.head.map((_, i) => (i === 0 ? 70 : rest));
    y -= 6; line([t.title], bold, [W - 2 * M]); line(t.head, bold, w);
    for (const r of t.rows) line(r, font, w);
  }
  return doc.save();
}

/** A ledger view for the accountant, as CSV or PDF: the same read and tables as the Accounting page. */
const accountingExport: StaffFile = async (staff, q) => {
  if (!finance(staff)) return notFound();
  const { VIEWS, isView, ledgerCsv, ledgerQuery, ledgerTables } = await import('@/features/money/ledger');
  if (!isView(q.view ?? '')) return new Response('Choose a view', { status: 400 });
  const query = ledgerQuery({ view: q.view ?? null, from: q.from ?? null, to: q.to ?? null, account: q.account ?? null });
  try {
    const d = await door<Record<string, unknown>>(staff, 'staff_read', 'accounting', query);
    const name = `zillions-${VIEWS[query.view].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(d.from)}-to-${String(d.to)}`;
    const head = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' };
    if (q.format === 'pdf') {
      const asOf = query.view === 'tb' || query.view === 'bs' || query.view === 'payouts';
      const body = await ledgerPdf(`Zillions: ${VIEWS[query.view]}`, `${asOf ? `As of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, in CAD. Zillions, custom merch (zillions.ink)`, ledgerTables(d));
      return new Response(new Uint8Array(body), { headers: { ...head, 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"` } });
    }
    return new Response(ledgerCsv(ledgerTables(d, true)), { headers: { ...head, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` } });
  } catch (e) { return new Response(dbMessage(e), { status: 422 }); }
};

/** The staff copy of a customer's invoice, the same PDF the customer gets. */
const orderInvoice: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  const { invoiceResponse } = await import('@/lib/invoice');
  const inv = await door<import('@/lib/invoice').Invoice | null>(staff, 'staff_read', 'order_invoice', { id: q.id });
  return inv ? invoiceResponse(inv) : notFound();
};

/** An invoice without an order, draft or sent, as its customer gets it. */
const writtenInvoice: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  const { writtenInvoiceResponse } = await import('@/features/money/written-invoice');
  const inv = await door<import('@/features/money/written-invoice').StaffInvoice | null>(staff, 'staff_read', 'invoice', { id: q.id });
  return inv ? writtenInvoiceResponse(inv) : notFound();
};
/** Who owes, one line for each open order and invoice. */
const invoicesOwing: StaffFile = async (staff) => {
  const d = await door<import('@/features/money/written-invoice').Owing>(staff, 'staff_read', 'invoices_owing', {});
  const rows = [['customer', 'email', 'kind', 'number', 'due', 'days_late', 'owed'].join(','), ...d.people.flatMap((p) => p.items.map((i) => [cell(p.name), cell(p.email), i.kind, cell(i.number), i.due, i.days, dollars(i.owed_cents)].join(',')))];
  return new Response(rows.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="zillions-who-owes-${d.on}.csv"`, 'cache-control': 'private, no-store' } });
};
/** The receipt of an expense. Finance and Admin; the database checks the role. */
const expenseReceipt: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '') || !finance(staff)) return notFound();
  return serveStored(await door<StoredRef>(staff, 'staff_read', 'expense_receipt', { id: q.id }));
};

/** The dispute kit as a PDF for the card provider. Finance, Support and Admin; the database checks the role. */
const disputeKit: StaffFile = async (staff, q) => {
  const id = q.id ?? '';
  if (!/^[A-Za-z0-9_]{5,80}$/.test(id)) return notFound();
  const { disputeKitSections } = await import('@/features/money/dispute-kit');
  let kit: import('@/features/money/dispute-kit').DisputeKit;
  try {
    kit = await door<import('@/features/money/dispute-kit').DisputeKit>(staff, 'staff_read', 'dispute_kit', { id });
    // Finance reads a hidden number. The card provider needs it whole: the same look as "Show the number", written down with who asked
    if (kit.order && phoneHidden(kit.order.customer_phone)) kit.order.customer_phone = (await door<{ message: string }>(staff, 'staff_do', 'phone_show', { order: kit.order.id })).message;
  }
  catch (e) { return new Response(dbMessage(e), { status: (e as { code?: string }).code === '42501' ? 404 : 422 }); }
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica); const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  doc.setTitle(`Dispute kit ${id}`);
  const W = 612, H = 792, M = 48, size = 10, lh = 14;
  const clean = (v: string) => v.replace(/[^\x20-\x7E]/g, '');
  let page = doc.addPage([W, H]); let y = H - M;
  const put = (text: string, f = font, s = size, color = rgb(0.1, 0.1, 0.1)) => {
    // wrap on words to the page width
    let lineText = '';
    const flush = () => { if (y < M + lh) { page = doc.addPage([W, H]); y = H - M; } page.drawText(lineText, { x: M, y, size: s, font: f, color }); y -= s + 4; lineText = ''; };
    for (const word of clean(text).split(' ')) {
      const next = lineText ? `${lineText} ${word}` : word;
      if (f.widthOfTextAtSize(next, s) > W - 2 * M && lineText) { flush(); lineText = word; } else lineText = next;
    }
    if (lineText) flush();
  };
  put(`${kit.business.name}: card dispute kit`, bold, 16);
  put(`Dispute ${kit.dispute.id}. Prepared ${isoDay()} by ${staff.name}.`, font, 9, rgb(0.35, 0.35, 0.35));
  for (const s of disputeKitSections(kit)) { y -= 10; put(s.title, bold, 12); for (const l of s.lines) { put(l); y -= 2; } }
  const body = await doc.save();
  return new Response(new Uint8Array(body), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-dispute-kit-${id}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
};

/** One version of a company document, for an Admin only. Never inline: the file downloads under a sandboxing policy. */
const companyDocument: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  let f: { key: string; content_type: string; title: string; version: number };
  try { f = await door(staff, 'admin_read', 'company_document_file', { id: q.id }); } catch { return notFound(); }
  const got = await files().get(f.key);
  if (!got) return notFound();
  const ext = f.key.split('.').pop();
  const name = `${f.title.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'document'}-v${f.version}.${ext}`;
  return new Response(Buffer.from(got.body), { headers: { 'content-type': f.content_type, 'content-disposition': `attachment; filename="${name}"`, 'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'x-robots-tag': 'noindex' } });
};

/** A document of an order (proof files, signed approvals) for any signed-in staff role; the database checks the file belongs to the order. */
const orderDocument: StaffFile = async (staff, q) => {
  if (!UUID.test(q.order_id ?? '') || !UUID.test(q.id ?? '')) return notFound();
  try { return serveStored(await door(staff, 'staff_read', 'order_document', { order_id: q.order_id, id: q.id })); } catch { return notFound(); }
};
/** A quality check photo for staff (every staff role reads jobs). */
const qcPhoto: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  try { return serveStored(await door<StoredRef>(staff, 'staff_read', 'qc_photo', { id: q.id })); } catch { return notFound(); }
};
/** A photo a customer sent with a problem report, for staff. */
const claimPhoto: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  try { return serveStored(await door<StoredRef>(staff, 'staff_read', 'claim_photo', { id: q.id })); } catch { return notFound(); }
};

/** One version of an investor library document, for an Admin only. The kit answers with a 5-minute signed link on this site: read it here, so the app never holds a link. */
const investorVersion: StaffFile = async (staff, q) => {
  if (staff.role !== 'admin' || !UUID.test(q.id ?? '')) return notFound();
  const [{ adminVersionGet }, { investorDeps }, { env }] = await Promise.all([import('@almash/kit/investor'), import('./investor'), import('./env')]);
  const r = await adminVersionGet(investorDeps(), staff.id, q.id!);
  const to = r.headers.get('location');
  if (r.status < 300 || r.status > 399 || !to) return notFound();
  const u = new URL(to, env.origin);
  if (u.origin !== env.origin) return new Response('This version is a link, not a file.', { status: 422 });
  const f = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!f?.ok) return notFound();
  return new Response(f.body, { headers: { 'content-type': f.headers.get('content-type') ?? 'application/pdf', 'content-disposition': 'attachment; filename="investor-document.pdf"', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex' } });
};

/** A document a print shop sent, and its signed agreement: Admin, Production and Finance. The database checks the role each time. */
const shopDocument: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  try { return serveStored(await door<StoredRef>(staff, 'staff_read', 'print_shop_document', { id: q.id })); } catch { return notFound(); }
};
const shopAgreement: StaffFile = async (staff, q) => {
  if (!UUID.test(q.id ?? '')) return notFound();
  try { return serveStored(await door<StoredRef>(staff, 'staff_read', 'print_shop_agreement_copy', { id: q.id })); } catch { return notFound(); }
};

const design: StaffFile = (_staff, q) => ownFile(q.key ?? '');

/** The signed PDF of a document to sign, with its certificate. The database checks the desk. */
const signedDocument: StaffFile = async (staff, q) => (await import('./sign-docs')).signDocs.staffDoc(new Request(`${env.origin}/api/staff/sign-doc/${encodeURIComponent(q.id ?? '')}?what=signed`), staff, q.id ?? '');

/** A picture sent with a bug report. */
const bugShot: StaffFile = async (staff, q) => (await import('./bug-report')).bugPicture(staff, q.id ?? '', Number(q.n ?? 0));

/** The names a staff desk link may ask for (the contract lists them too: src/features/mobile/contract.ts STAFF_FILE_NAMES). */
export const STAFF_FILES: Readonly<Record<string, StaffFile>> = {
  money_export: moneyExport, money_pdf: moneyPdf, model_excel: modelExcel, accounting_export: accountingExport, order_invoice: orderInvoice, written_invoice: writtenInvoice, invoices_owing: invoicesOwing, expense_receipt: expenseReceipt, dispute_kit: disputeKit,
  company_document_file: companyDocument, order_document: orderDocument, qc_photo: qcPhoto, claim_photo: claimPhoto, design, investor_version: investorVersion, sign_doc_file: signedDocument, bug_picture: bugShot, shop_document: shopDocument, shop_agreement: shopAgreement
};
