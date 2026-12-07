import { investorStatementPdf } from '@/server/investors';

export const dynamic = 'force-dynamic';
// An investor's statement for a year, as a PDF, by the private key of their page.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; year: string }> }) {
  const { token, year } = await params;
  return investorStatementPdf(token, year);
}
