import 'server-only';
import { cookieName } from '@almash/kit/sso';
import { createLensIngest, createLensStaff } from '@almash/kit/lens/server';
import { callNamed } from './db';
import { LENS_SKIP } from '@/lib/lens-skip';
import { CUSTOMER_COOKIE, callerKey, currentStaff } from './session';
import { env } from './env';

// Lens (REQ-112, kit 0.46.0): the recorder's route and the staff route. A signed-in person keeps clicks only, no page copy,
// never watched live: the customer session cookie and the hub SSO cookie. Admin and Sales only (the database checks the role
// and the second step again).
const SIGNED = [cookieName(env.slug), 'zil_staff', CUSTOMER_COOKIE];
const signedIn = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => SIGNED.some((n) => c.startsWith(`${n}=`)));
const rpc = <T,>(fn: string, a: Record<string, unknown>) => callNamed<T>(fn as never, a as never);
export const lensIngest = createLensIngest({ rpc, visitor: () => callerKey(), signedIn, skip: LENS_SKIP, allowHeadless: !env.isProduction });
export const lensStaff = createLensStaff({
  rpc,
  staff: async () => { const s = await currentStaff(); return s && s.aal === 'aal2' && (s.role === 'admin' || s.role === 'sales') ? { id: s.id, aal: s.aal } : null; },
  stale: lensIngest.stale
});
