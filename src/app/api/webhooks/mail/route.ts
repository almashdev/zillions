import { takeMail } from '@almash/kit/mail-in';
import { call } from '@/server/db';
import { env } from '@/server/env';

// An email to one of our desks (REQ-142). Cloudflare hands each one to our mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// anything unsigned is refused, and without the secret the door is shut. A customer's email becomes a lead (app.inbound_mail_take), which code,
// the website's AI, an agent and then a person answer. A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic';
const DESKS = ['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@zillions.ink`);
const CUSTOMER = /\b(quote|order|print(s|ed|ing)?|(t-?)?shirts?|hoodies?|caps?|mugs?|merch|embroider(y|ed)|artwork|proof|my design|[ZQ]-\d{3,})\b/i;
export const POST = (req: Request): Promise<Response> => takeMail(req, { secret: env.mailInSecret, ours: DESKS, customer: CUSTOMER, file: (p) => call('inbound_mail_take', p) });
