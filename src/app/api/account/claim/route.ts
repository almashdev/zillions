import { json, refuse } from '@/server/http';
import { currentCustomer } from '@/server/session';
import { submitClaim } from '@/server/claims';

// A customer reports a problem with an order that has shipped, with up to 6 photos (see server/claims.ts).
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to send the report.', 401);
  const r = await submitClaim(me.id, req);
  return r.ok ? json({ ok: true, message: r.message }) : refuse(r.message, r.status);
}
