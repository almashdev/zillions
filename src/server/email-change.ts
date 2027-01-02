import 'server-only';
import { call } from './db';
import { queueEmail } from './email';
import { newToken, sha256 } from './session';
import type { StoreBrand } from '../../emails/theme';

// The customer's new sign-in email (db/migrations/0236_account_merge.sql): the site's profile page and the app both call this. The link goes to
// the new address only; the database changes the email when it is confirmed from there.
export async function askEmailChange(customer: string, email: string, session: string | null, origin: string, store?: StoreBrand | null): Promise<string> {
  const token = newToken();
  const r = await call<{ email: string; first_name: string; taken: boolean }>('email_change_ask', customer, email.slice(0, 254), sha256(token), session ? sha256(session) : null);
  await queueEmail('account_email_confirm', r.email, { first_name: r.first_name, taken: r.taken, link: `${origin}/account/email?t=${token}` }, store);
  return `We sent a link to ${r.email}. Open it within an hour and confirm. Until then you sign in as before.`;
}
export async function confirmEmailChange(token: string): Promise<string> {
  const r = await call<{ email: string }>('email_change_confirm', sha256(token.slice(0, 100)));
  return `Done. You sign in with ${r.email} from now on.`;
}
