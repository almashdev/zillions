import 'server-only';
import { call } from './db';
import { queueEmail } from './email';
import { newToken, sha256 } from './session';
import type { StoreBrand } from '../../emails/theme';

// The customer's new sign-in email (db/migrations/0241_account_merge.sql): the site's profile page and the app both call this. The link goes to
// the new address only; the database changes the email when it is confirmed from there. The same link, asked by our team, joins two accounts.
export async function askEmailChange(customer: string, email: string, origin: string, store?: StoreBrand | null): Promise<string> {
  const token = newToken();
  const r = await call<{ email: string; account: string; first_name: string; taken: boolean }>('email_change_ask', customer, email.slice(0, 254), sha256(token));
  await queueEmail('account_email_confirm', r.email, { first_name: r.first_name, account: r.account, taken: r.taken, link: `${origin}/account/email?t=${token}` }, store);
  return `We sent a link to ${r.email}. Open it within an hour and confirm. Until then you sign in as before.`;
}
/** session: the sign-in of the browser or phone that pressed the link; every other one of the account ends. */
export async function confirmEmailChange(token: string, session: string | null): Promise<string> {
  const r = await call<{ email: string; joined?: boolean; signed_in?: boolean }>('email_change_confirm', sha256(token.slice(0, 100)), session ? sha256(session) : null);
  if (r.joined) return `Done. Your two accounts are one now. Sign in with either address: we send you a link.`;
  return `Done. You sign in with ${r.email} from now on.${r.signed_in ? '' : ' Every device is signed out.'}`;
}
