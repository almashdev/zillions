import { helcimConfirm } from '@almash/kit/payments';
import { helcimOnly } from '@/server/helcim';
import { allowed } from '@/server/session';
import { tooMany } from '@/server/http';

// What the HelcimPay.js card window reported in the browser (features/checkout/HelcimCard.tsx), for the payment of its
// checkout session (ported from EJAR). The kit checks the answer's hash with the session's secret (kept on this server)
// and reads the transaction again from Helcim before the payment counts; the card form then settles the order.
// Cross-site posts are refused by the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly();
  if (!h) return Response.json({ ok: false, error: 'Helcim is not the card processor' }, { status: 409 });
  if (!(await allowed('helcim-confirm', 60, '1 hour'))) return tooMany();
  const r = await helcimConfirm(h, await req.text());
  return Response.json(r.body, { status: r.status });
}
