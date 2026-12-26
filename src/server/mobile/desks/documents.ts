import 'server-only';
import { stateLine, STATE_WORD, type DocRow, type DocView } from '@almash/kit/sign-docs';
import type { DBlock } from '@/features/mobile/desk';
import { isRefusal } from '@/server/sign-docs';
import { door } from '@/server/session';
import { act, input, join, read, row, text, when, type Builder } from './kit';

// Documents to sign (src/app/staff/documents): a PDF is prepared on the website; here staff follow it, remind, withdraw and download it.
const TZ = 'America/Toronto', UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TONE = { signed: 'ok', expired: 'bad', draft: 'accent', withdrawn: 'accent' } as const;
export const documents: Builder = async ({ staff, path }) => {
  const rows = (await read<DocRow[]>(staff, 'staff_read', 'sign_docs')) ?? [];
  return { path, title: 'Documents to sign', purpose: 'Upload a PDF and mark its places on the website. Here you follow it until everyone has signed.', up: '/staff', blocks: [
    { t: 'list', search: true, empty: 'No documents yet.', rows: rows.map((r) => row(r.id, r.title, { detail: join(r.number, ...r.signers.map((x) => x.name), stateLine(r, TZ)), path: `/staff/documents/${r.id}`,
      badge: { text: STATE_WORD[r.state], tone: (TONE as Record<string, 'ok' | 'bad' | 'accent'>)[r.state] ?? 'warn' } })) }] };
};
export const documentToSign: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  const d = UUID.test(id) ? await door<DocView>(staff, 'staff_read', 'sign_doc', { id }).catch((e: unknown) => { if (isRefusal(e)) return null; throw e; }) : null;
  if (!d) return null;
  const live = ['sent', 'opened', 'part', 'expired'].includes(d.state), blocks: DBlock[] = [
    { t: 'kv', rows: [['Number', d.number], ['Where it stands', stateLine(d, TZ)], ...(d.by ? [['Made by', d.by]] : []), ...(d.withdrawn_why ? [['Why withdrawn', d.withdrawn_why]] : [])] }];
  if (d.state === 'draft') blocks.push(text('Mark the places and send it on the website.', true));
  if (d.state === 'signed') blocks.push({ t: 'links', items: [{ label: 'Download the signed PDF', file: 'sign_doc_file', query: { id: d.id } }] });
  blocks.push({ t: 'list', title: 'Who signs', empty: 'Nobody yet.', rows: d.signers.map((x) => row(x.id, x.name, { detail: join(x.email, x.signed_at ? `signed ${when(x.signed_at)}` : x.ended ? 'the link has ended' : x.opened_at ? `opened ${when(x.opened_at)}` : d.sent_at ? 'not opened yet' : 'not sent yet'),
    acts: live && x.can_remind ? [act('sign_remind', 'Send a reminder', { fields: { id: d.id, signer: x.id }, quiet: true, done: 'Reminder sent.' })] : [] })) });
  if (live) blocks.push({ t: 'card', title: 'Withdraw it', blocks: [text('Its links stop working. A document that everyone signed stays.', true), { t: 'form', act: act('sign_withdraw', 'Withdraw', { fields: { id: d.id }, quiet: true, confirm: 'Withdraw this document?', done: 'Withdrawn. Its links do not work any more.',
    inputs: [input('note', d.any_signed ? 'Why (those who signed read it)' : 'Why (optional)', { required: d.any_signed, max: 300 })] }) }] });
  return { path, title: d.title, kicker: STATE_WORD[d.state], up: '/staff/documents', blocks };
};
