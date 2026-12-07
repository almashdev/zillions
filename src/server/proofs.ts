import 'server-only';
import { completeSignature, createSignRequest, runPdfJobs, signedCopyHandler, signPage, type EsignDb } from '@almash/kit/esign';
import { isLinkToken, linkTokenHash } from '@almash/kit/payments';
import { call, callNamed, dbMessage, type Arg } from './db';
import { files, saveProof } from './storage';
import { door, type Staff } from './session';
import type { AppFunction } from '@/lib/db/types';

// Artwork proofs over the kit's e-signature engine (db/migrations/0021_proofs.sql). Staff add a proof file; the customer
// signs the artwork approval for that exact file (its SHA-256 is in the text) or asks for changes. The signed copy with
// its certificate is made afterwards by the tick (PDF jobs).
export const esign: EsignDb = { rpc: (fn, args) => callNamed(fn as AppFunction, (args ?? {}) as Record<string, Arg>) };
const KIND = 'artwork_approval';
interface Added { id: string; version: number; order_id: string; signer_name: string; signer_email: string; fields: Record<string, string> }

async function linkDays(): Promise<string> {
  const s = await call<{ link_days?: number } | null>('setting', 'proof');
  return `${Math.min(Math.max(Number(s?.link_days ?? 14), 1), 60)} days`;
}

/** Staff: store the file, add the proof, make its sign link and send it to the customer. */
export async function sendProof(staff: Staff, orderId: string, bytes: Uint8Array, filename: string, note: string): Promise<{ ok: true; version: number } | { ok: false; message: string }> {
  const saved = await saveProof(bytes);
  if (!saved.ok) return saved;
  const p = await door<Added>(staff, 'staff_do', 'proof_add', { order_id: orderId, storage_key: saved.key, sha256: saved.sha256, bytes: bytes.length, content_type: saved.kind.contentType, filename, note });
  const r = await createSignRequest(esign, { staffId: staff.id, kind: KIND, subject: `order:${p.order_id}`, signerName: p.signer_name, signerEmail: p.signer_email, fields: p.fields, expiresIn: await linkDays() });
  await door(staff, 'staff_do', 'proof_send', { id: p.id, sign_request_id: r.id, token: r.token });
  return { ok: true, version: p.version };
}

/** The customer, from the order page: a fresh sign link for the open proof (the emailed one closes). */
export async function freshProofLink(orderToken: string): Promise<string | null> {
  const p = await call<Added | null>('proof_open', orderToken);
  if (!p) return null;
  const r = await createSignRequest(esign, { staffId: null, kind: KIND, subject: `order:${p.order_id}`, signerName: p.signer_name, signerEmail: p.signer_email, fields: p.fields, expiresIn: await linkDays() });
  await call('proof_relink', orderToken, p.id, r.id);
  return r.token;
}

export interface ProofForSign { proof_id: string; version: number; status: string; note: string | null; order_number: string; order_token: string; storage_key: string; content_type: string; filename: string | null }
export async function proofForSign(token: string): Promise<ProofForSign | null> {
  if (!isLinkToken(token)) return null;
  return call<ProofForSign | null>('proof_for_sign', await linkTokenHash(token));
}
export async function signFacts(token: string) { return signPage(esign, token); }
export async function sign(token: string, signedName: string, consent: boolean, contentSha256: string, ip: string | null, userAgent: string | null) {
  const f = await signPage(esign, token);
  if (!f) return { ok: false as const, message: 'This link is not valid.' };
  return completeSignature(esign, token, f, { method: 'typed', signedName, consent, contentSha256, ip, userAgent });
}
export async function askChanges(token: string, note: string) {
  if (!isLinkToken(token)) return { ok: false };
  return call<{ ok: boolean }>('proof_request_changes', await linkTokenHash(token), note);
}

/** The tick: signed copies (PDF with the certificate) for every signature waiting for one. */
export async function runSignedCopies(): Promise<void> {
  const r = await runPdfJobs(esign, { signed_copy: signedCopyHandler(esign, files()) });
  if (r.failed > 0) throw new Error(`${r.failed} signed cop${r.failed === 1 ? 'y' : 'ies'} failed: ${r.errors[0]?.error ?? ''}`);
}

/** The signature of the sign page and the app: the database accepts it only for that exact text and signer. */
export async function signProof(token: string, name: string, consent: boolean, content: string, ip: string | null, userAgent: string | null): Promise<{ ok: boolean; message?: string }> {
  if (!token || !/^[0-9a-f]{64}$/.test(content)) return { ok: false, message: 'This page could not be read. Reload it and try again.' };
  try {
    const r = await sign(token, name, consent, content, ip, userAgent);
    return r.ok ? { ok: true } : { ok: false, message: r.message };
  } catch (e) { return { ok: false, message: e instanceof Error && /does not match what was sent/.test(e.message) ? e.message : dbMessage(e) }; }
}
