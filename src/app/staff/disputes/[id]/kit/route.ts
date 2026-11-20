import { dbMessage } from '@/server/db';
import { currentStaff, door } from '@/server/session';
import { disputeKitSections, type DisputeKit } from '@/features/money/dispute-kit';

// The dispute kit as a PDF for the card provider. Finance, Support and Admin; the database checks the role. Never cached.
export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  const id = (await params).id;
  if (!staff || !/^[A-Za-z0-9_]{5,80}$/.test(id)) return new Response('Not found', { status: 404 });
  let kit: DisputeKit;
  try { kit = await door<DisputeKit>(staff, 'staff_read', 'dispute_kit', { id }); }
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
  put(`Dispute ${kit.dispute.id}. Prepared ${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' })} by ${staff.name}.`, font, 9, rgb(0.35, 0.35, 0.35));
  for (const s of disputeKitSections(kit)) { y -= 10; put(s.title, bold, 12); for (const l of s.lines) { put(l); y -= 2; } }
  const body = await doc.save();
  return new Response(new Uint8Array(body), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-dispute-kit-${id}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
