import 'server-only';
import { beginCustomerSignIn, customerLoginRoutes, customerSignInNotice } from '@almash/kit/customer-login';
import { call, cached } from './db';
import { env } from './env';
import { CUSTOMER_COOKIE, newToken, sha256 } from './session';
import { jtiStore } from './sso';

// One Almash login for customers (almash REQ-114, kit customer-login): the hub proves the email address, app.almash_signin
// (0109) decides what it opens. Only on the Zillions site itself: a print shop's store never names Almash.
const SIGN_IN = '/account/login';
const hub = { hubPublicUrl: env.hubPublicUrl, hubInternalUrl: env.hubInternalUrl, hubIssuer: env.hubIssuer, keyId: env.hubCallKeyId, keySecret: env.hubCallSecret };

export const almash = customerLoginRoutes({
  slug: env.slug, env: hub, jti: jtiStore, hosts: [new URL(env.origin).host], signInPath: SIGN_IN,
  openCustomerSession: async ({ email }) => {
    const session = newToken();
    const r = await call<{ ok: boolean; reason?: 'no_account' | 'closed' | 'own_way_in' }>('almash_signin', email, sha256(session));
    if (r.ok) return { ok: true, setCookies: [`${CUSTOMER_COOKIE}=${session}; Path=/; Max-Age=${30 * 86400}; HttpOnly; SameSite=Lax${env.isProduction ? '; Secure' : ''}`] };
    // staff and print shops: back to the sign-in page with our own words and no session (the kit has no reason for this)
    if (r.reason === 'own_way_in') return { ok: true, setCookies: [], next: `${SIGN_IN}?almash=own_way_in` };
    return { ok: false, reason: r.reason ?? 'no_account' };
  }
});

/** The words on the sign-in page for ?almash=<reason>; null for anything we did not send. */
export const almashNotice = (reason: unknown): string | null =>
  reason === 'own_way_in' ? 'This address belongs to a print shop or to our team, so the Almash login does not open it. Print shops: use the email link below.' : customerSignInNotice(reason);

/** The button shows only while the hub has the login switched on for Zillions: a sign-in with no person in it is answered with
 *  "switched_off" or sent on to the hub's sign-in page. Asked at most once a minute; a hub that does not answer counts as off. */
export const almashLoginOn = (): Promise<boolean> => cached('almash_login', 60_000, async () => {
  if (!hub.hubInternalUrl || !hub.keyId || !hub.keySecret) return false;
  try {
    const r = await fetch(beginCustomerSignIn({ slug: env.slug, hubPublicUrl: hub.hubInternalUrl }).url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(1500) });
    const to = r.headers.get('location');
    return r.status === 303 && !!to && new URL(to, hub.hubInternalUrl).searchParams.get('error') === null;
  } catch { return false; }
});
