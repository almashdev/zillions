import { dbMessage } from '@/server/db';
import { currentStaff, door } from '@/server/session';
import { VIEWS, isView, ledgerCsv, ledgerQuery, ledgerTables, type LedgerTable } from '@/features/money/ledger';

// A ledger view for the accountant, as CSV or PDF: the same read and tables as the Accounting page. Finance and Admin;
// the database checks the role too. Nothing is cached.
export const dynamic = 'force-dynamic';

async function pdf(title: string, sub: string, tables: LedgerTable[]): Promise<Uint8Array> {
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

export async function GET(req: Request) {
  const staff = await currentStaff();
  if (!staff || !['admin', 'finance'].includes(staff.role)) return new Response('Not found', { status: 404 });
  const u = new URL(req.url).searchParams;
  if (!isView(u.get('view') ?? '')) return new Response('Choose a view', { status: 400 });
  const q = ledgerQuery({ view: u.get('view'), from: u.get('from'), to: u.get('to'), account: u.get('account') });
  try {
    const d = await door<Record<string, unknown>>(staff, 'staff_read', 'accounting', q);
    const name = `zillions-${VIEWS[q.view].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(d.from)}-to-${String(d.to)}`;
    const head = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' };
    if (u.get('format') === 'pdf') {
      const asOf = q.view === 'tb' || q.view === 'bs' || q.view === 'payouts';
      const body = await pdf(`Zillions: ${VIEWS[q.view]}`, `${asOf ? `As of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, in CAD. Zillions, custom merch (zillions.ink)`, ledgerTables(d));
      return new Response(new Uint8Array(body), { headers: { ...head, 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"` } });
    }
    return new Response(ledgerCsv(ledgerTables(d, true)), { headers: { ...head, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` } });
  } catch (e) { return new Response(dbMessage(e), { status: 422 }); }
}
