import { takeMail } from '@almash/kit/mail-in';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { setting } from '@/server/settings';

// An email to one of our desks (REQ-142). Cloudflare hands each one to our mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// an Interac notice about an e-Transfer to our payment address goes to app.bank_receipt_take (0216). Anything unsigned is refused, and without the secret the door is shut. A customer's email becomes a lead and a line in the staff inbox (app.inbox_mail_in, 0226), which code,
// the website's AI, an agent and then a person answer. A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic';
const DESKS = ['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@zillions.ink`);
const CUSTOMER = /\b(quote|order|print(s|ed|ing)?|(t-?)?shirts?|hoodies?|caps?|mugs?|merch|embroider(y|ed)|artwork|proof|my design|[ZQ]-\d{3,})\b/i;
export const POST = async (req: Request): Promise<Response> => {
  const pay = ((await setting<{ etransfer_email?: string }>('invoice')).etransfer_email ?? '').trim().toLowerCase();
  return takeMail(req, { secret: env.mailInSecret, ours: [...new Set([...DESKS, pay].filter(Boolean))], customer: CUSTOMER, file: (p) => call('inbox_mail_in', p),
    payTo: [pay].filter(Boolean), receipt: (p) => call('bank_receipt_take', p) });
};
