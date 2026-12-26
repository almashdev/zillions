import 'server-only';
import { MAX_VOICE_BYTES, VOICE_DAILY_CAP, appVoice } from '@almash/kit/dictation';
import { bearerToken } from '@/features/mobile/contract';
import { call } from '../db';
import { sha256, type Customer } from '../session';
import { fail, H } from './respond';
import { staffFromToken } from './staff';

// "Speak instead of typing" and "Fill by voice" in the phone app (REQ-112, kit dictation), for staff and customers: the
// recording becomes words and is thrown away. Clips a person a day.
const CUSTOMER_CLIPS = 20;
/** The posted form, read only up to `max` bytes; null when it is larger or not a form. */
async function smallForm(req: Request, max: number): Promise<FormData | null> {
  const type = req.headers.get('content-type') ?? '';
  if (!/^multipart\/form-data;/i.test(type) || !req.body || Number(req.headers.get('content-length') ?? 0) > max) return null;
  let n = 0;
  const cap = new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { n += chunk.byteLength; if (n > max) c.error(new RangeError('too big')); else c.enqueue(chunk); } });
  return new Response(req.body.pipeThrough(cap), { headers: { 'content-type': type } }).formData().catch(() => null);
}
export async function mobileVoice(req: Request): Promise<Response> {
  const token = bearerToken(req.headers.get('authorization'));
  const staff = token ? await staffFromToken(token) : null;
  const who = staff?.staff.id ?? (token ? ((await call<Customer | null>('session_customer', sha256(token)).catch(() => null))?.id ?? null) : null);
  // read only for a person who is signed in
  const form = who && req.method === 'POST' ? await smallForm(req, MAX_VOICE_BYTES + 64 * 1024) : null;
  if (who && req.method === 'POST' && !form) return fail('bad_request', 'The recording must be under 10 MB.', 413);
  const within = (id: string) => call<boolean>('rate_check', `voice:${id}`, staff ? VOICE_DAILY_CAP : CUSTOMER_CLIPS, '1 day').catch(() => false);
  const r = await appVoice(form ? new Request(req.url, { method: 'POST', body: form }) : req, { who, within, env: process.env });
  return Response.json(r.body, { status: r.status, headers: H });
}
