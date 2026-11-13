import { headers } from 'next/headers';
import { body, json, refuse, str, tooMany } from '@/server/http';
import { dbMessage } from '@/server/db';
import { sign } from '@/server/proofs';
import { allowed } from '@/server/session';

// The signature: the typed name, the consent box and the content key of the text shown. The database accepts it only
// for that exact text and that signer.
export async function POST(req: Request) {
  if (!(await allowed('sign', 10, '10 minutes'))) return tooMany();
  const b = await body(req, 4000);
  const token = str(b?.token, 64) ?? '', name = str(b?.name, 120) ?? '', content = str(b?.content, 64) ?? '';
  if (!b || !token || !/^[0-9a-f]{64}$/.test(content)) return refuse('This page could not be read. Reload it and try again.');
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  try {
    const r = await sign(token, name, b.consent === true, content, ip, h.get('user-agent')?.slice(0, 400) ?? null);
    return r.ok ? json({ ok: true }) : refuse(r.message);
  } catch (e) { return refuse(e instanceof Error && /does not match what was sent/.test(e.message) ? e.message : dbMessage(e)); }
}
