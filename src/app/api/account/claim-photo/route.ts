import { json, refuse } from '@/server/http';
import { currentCustomer } from '@/server/session';
import { claimPhoto } from '@/server/claims';

// One photo of a problem report, sent in the background while the customer writes the report (see server/claims.ts).
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to add the photo.', 401);
  const r = await claimPhoto(me.id, req);
  return r.ok ? json({ ok: true, id: r.id }) : refuse(r.message, r.status);
}
