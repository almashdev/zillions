import { json, refuse } from '@/server/http';
import { currentCustomer } from '@/server/session';
import { addQcPhoto } from '@/server/shop-core';

// A print shop adds one quality check photo to a job (see addQcPhoto in server/shop-core.ts).
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to continue.', 401);
  const r = await addQcPhoto(me.id, req);
  return r.ok ? json({ ok: true, message: r.message }) : refuse(r.message, r.status);
}
