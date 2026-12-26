import { call } from '@/server/db';
import { currentCustomer } from '@/server/session';
import { json } from '@/server/http';

/** Who is signed in. With ?contact=1 also their own email and phone, so a form is filled in for them. */
export async function GET(req: Request) {
  const c = await currentCustomer().catch(() => null);
  const p = c && new URL(req.url).searchParams.has('contact') ? await call<{ email: string; phone: string | null } | null>('customer_profile', c.id).catch(() => null) : null;
  return json({ signedIn: !!c, name: c?.name ?? null, ...(p ? { email: p.email, phone: p.phone } : {}) });
}
