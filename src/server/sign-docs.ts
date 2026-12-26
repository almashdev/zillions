import 'server-only';
import { after } from 'next/server';
import { crossSiteWriteRefused } from '@almash/kit/security';
import type { SignMail } from '@almash/kit/sign-docs';
import { createSignDocs } from '@almash/kit/sign-docs/server';
import { clientIp } from '@/lib/client-ip';
import type { AppFunction } from '@/lib/db/types';
import { callNamed, type Arg } from './db';
import { queueDocumentEmail } from './email';
import { env } from './env';
import { originOf } from './http';
import { door, type Staff } from './session';
import { files } from './storage';

/** An address that bounced gets nothing, and staff are told so at once: the answer is false. */
async function mail(m: SignMail & { url: string }): Promise<boolean> {
  const { name = '', number, title, due_on, note } = m.vars;
  const vars = { first_name: name.split(' ')[0], document_number: number, document_title: title, sign_by: due_on, withdrawn_why: note, document_url: m.url };
  try { return await queueDocumentEmail(m.code, m.to, vars, m.dedupe, { id: /[0-9a-f-]{36}$/.exec(m.url)?.[0], number, title }); }
  catch (e) { console.error(`email ${m.code} was not queued: ${e instanceof Error ? e.name : 'error'}`); return false; }
}

/** A sentence of the database for the person (the codes our functions raise with, src/server/db.ts dbMessage). */
export const isRefusal = (e: unknown): e is Error => e instanceof Error && ['42501', '22023', 'P0001', 'P0002'].includes((e as { code?: string }).code ?? '');

// Documents to sign (kit sign-docs, REQ-112). The database decides who sees what; the kit moves the PDFs, makes the signed
// copy and answers the requests. /sign is the address of artwork proofs, so a document opens at /document.
export const signDocs = createSignDocs<Staff>({
  door: (staff, kind, name, p) => door(staff, kind, name, p),
  rpc: (fn, args) => callNamed(fn as AppFunction, args as Record<string, Arg>),
  store: async () => files(),
  mail,
  isRefusal,
  origin: () => env.origin,
  // the proxy refuses a write from another website first; this one stays for a route that is ever left out of it
  crossSite: (req) => crossSiteWriteRefused(req.method, originOf(req) + new URL(req.url).pathname, req.headers.get('origin'), req.headers.get('sec-fetch-site'), []),
  clientIp: (h) => clientIp((n) => h.get(n)),
  salt: env.visitorSalt,
  timeZone: 'America/Toronto',
  base: '/staff/documents',
  later: (work) => after(work)
});
