import { uploadKey } from '@almash/kit/uploads/server';
import { json, refuse } from '@/server/http';
import { currentCustomer } from '@/server/session';
import { shopJobStep } from '@/server/shop-core';

// The next step of a job that waited on the device for its quality check photos (features/uploads/queue.ts). The same
// rules as the button's own action: the database refuses the step while a photo is missing.
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to continue.', 401);
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse('This could not be read. Reload the page.'); }
  const r = await shopJobStep(me.id, form, uploadKey(req.headers));
  return r.ok ? json({ ok: true, message: r.message }) : refuse(r.message, r.status ?? 400);
}
