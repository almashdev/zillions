import { guideMeBody } from '@almash/kit/guide-me';
import { call } from '@/server/db';
import { currentCustomer, currentStaff } from '@/server/session';

// Guide me (0060; kit guide-me, as the Almash site has it) for the signed-in person: staff, or a customer with ?as=customer
// (the account portal). GET the preference and the run to resume; POST pref, start, step and end (kit guide-me/server.ts
// says the shapes). The person is the signed-in one, never an id from the browser; 401 keeps nothing on the server.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
async function who(req: Request): Promise<{ kind: string; id: string } | null> {
  if (new URL(req.url).searchParams.get('as') === 'customer') { const c = await currentCustomer(); return c ? { kind: 'customer', id: c.id } : null; }
  const s = await currentStaff(); return s ? { kind: 'staff', id: s.id } : null;
}
export async function GET(req: Request) {
  const p = await who(req);
  if (!p) return Response.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  return Response.json((await call('guide_me_state', p.kind, p.id).catch(() => null)) ?? { on: false, run: null }, { headers: H });
}
export async function POST(req: Request) {
  const p = await who(req);
  if (!p) return Response.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  const b = guideMeBody(await req.json().catch(() => null));
  if (!b) return Response.json({ error: 'Unknown operation' }, { status: 400, headers: H });
  const r = await call('guide_me_do', p.kind, p.id, b).catch(() => null);
  return r ? Response.json(r, { headers: H }) : Response.json({ ok: false }, { status: 400, headers: H });
}
