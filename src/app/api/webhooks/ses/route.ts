import { sesEvents, verifySns } from '@almash/kit/email';
import { call } from '@/server/db';
import { env } from '@/server/env';

// Bounces and complaints from Amazon SES arrive through SNS. The message signature is verified first; a bounced or
// complaining address is suppressed and never mailed again. Fails closed without the topic setting.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const raw = await req.text();
  if (!env.snsTopicArn) return new Response('Not found', { status: 404 });
  const v = await verifySns(raw, { topicArn: env.snsTopicArn });
  if (!v.ok) return Response.json({ ok: false }, { status: 400 });
  if (v.message.Type === 'SubscriptionConfirmation' && v.message.SubscribeURL) { await fetch(v.message.SubscribeURL).catch(() => {}); return Response.json({ ok: true }); }
  for (const ev of sesEvents(v.message.Message ?? '')) await call('email_suppress', ev.email, ev.kind);
  return Response.json({ ok: true });
}
