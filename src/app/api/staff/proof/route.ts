import { dbMessage } from '@/server/db';
import { json, refuse } from '@/server/http';
import { MAX_PROOF_BYTES } from '@/server/storage';
import { sendProof } from '@/server/proofs';
import { currentStaff } from '@/server/session';
import { once } from '@/server/uploads';
import { uploadKey } from '@almash/kit/uploads/server';

// Staff send a proof: the file is checked by its bytes and stored privately, the database adds the proof (role and
// order checks there), and the customer gets a sign link by email.
export async function POST(req: Request) {
  const staff = await currentStaff();
  if (!staff) return refuse('Sign in again to continue.', 401);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PROOF_BYTES + 100_000) return refuse('The proof is larger than 25 MB.', 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse('The file could not be read.'); }
  const file = form.get('file'), order = String(form.get('order_id') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(order)) return refuse('That order does not exist.');
  if (!(file instanceof File) || file.size === 0) return refuse('Choose the proof file.');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()), name = String(form.get('name') ?? '') || file.name;
    const r = await once<{ ok: true; version: number }>(staff.id, 'proof', uploadKey(req.headers), async () => {
      const p = await sendProof(staff, order, bytes, name.slice(0, 120), String(form.get('note') ?? '').slice(0, 1000));
      return p.ok ? { ok: true, version: p.version } : { ok: false, message: p.message, status: 400 };
    });
    return r.ok ? json({ ok: true, message: `Proof ${r.version} is on its way to the customer.` }) : refuse(r.message, r.status);
  } catch (e) { return refuse(dbMessage(e), (e as { code?: string })?.code === '42501' ? 403 : 400); }
}
