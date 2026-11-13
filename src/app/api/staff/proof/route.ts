import { dbMessage } from '@/server/db';
import { json, refuse } from '@/server/http';
import { MAX_PROOF_BYTES } from '@/server/storage';
import { sendProof } from '@/server/proofs';
import { currentStaff } from '@/server/session';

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
    const r = await sendProof(staff, order, new Uint8Array(await file.arrayBuffer()), file.name.slice(0, 120), String(form.get('note') ?? '').slice(0, 1000));
    return r.ok ? json({ ok: true, message: `Proof ${r.version} is on its way to the customer.` }) : refuse(r.message);
  } catch (e) { return refuse(dbMessage(e), (e as { code?: string })?.code === '42501' ? 403 : 400); }
}
