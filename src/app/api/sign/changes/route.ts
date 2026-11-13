import { body, json, refuse, str, tooMany } from '@/server/http';
import { dbMessage } from '@/server/db';
import { askChanges } from '@/server/proofs';
import { allowed } from '@/server/session';

// The customer asks for changes to a proof in place of signing.
export async function POST(req: Request) {
  if (!(await allowed('sign_changes', 5, '10 minutes'))) return tooMany();
  const b = await body(req, 6000);
  const token = str(b?.token, 64) ?? '';
  if (!b || !token) return refuse('This page could not be read. Reload it and try again.');
  try { const r = await askChanges(token, str(b.note, 2000) ?? ''); return r.ok ? json({ ok: true }) : refuse('This link is not valid.'); }
  catch (e) { return refuse(dbMessage(e)); }
}
