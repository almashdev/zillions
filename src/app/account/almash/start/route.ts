import { safeNext } from '@almash/kit/security';
import { almash } from '@/server/almash-login';
import { tooMany } from '@/server/http';
import { allowed } from '@/server/session';

// "Continue with your Almash account": off to the hub, with a state and a nonce in a cookie of this browser.
export const dynamic = 'force-dynamic';
export async function GET(req: Request): Promise<Response> {
  if (!(await allowed('almash-start', 20))) return tooMany();
  const u = new URL(req.url);
  u.searchParams.set('next', safeNext(u.searchParams.get('next'), '/account/orders'));   // there is no page at /account
  u.searchParams.delete('app');   // the phone app has its own sign-in and no page that takes this answer
  return almash.start(new Request(u, { headers: req.headers }));
}
