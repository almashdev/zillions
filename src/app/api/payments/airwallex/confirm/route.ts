import { airwallexConfirm } from '@almash/kit/payments';
import { airwallexOnly } from '@/server/airwallex';
import { allowed } from '@/server/session';
import { tooMany } from '@/server/http';

// What the Airwallex payment form reported in the browser (features/checkout/AirwallexCard.tsx). The kit reads the
// payment again from Airwallex before it counts; the card form then settles the order. Cross-site posts are refused by
// the proxy before this runs.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly();
  if (!a) return Response.json({ ok: false, error: 'Airwallex is not the card processor' }, { status: 409 });
  if (!(await allowed('airwallex-confirm', 60, '1 hour'))) return tooMany();
  const r = await airwallexConfirm(a, await req.text());
  return Response.json(r.body, { status: r.status });
}
