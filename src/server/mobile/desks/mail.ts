import { stop } from '@almash/kit/time';
import 'server-only';
import { MAIL_FROM_THEM, mailNote, type MailRow } from '@/features/staff/record-mail';
import type { DBlock } from '@/features/mobile/desk';
import type { Staff } from '@/server/session';
import { read, text, when } from './kit';

/** What the customer wrote by email, under the Email card of an order or a customer (src/features/staff/RecordMail.tsx). */
export async function mailCard(staff: Staff, of: { order: string } | { customer: string }): Promise<DBlock[]> {
  const rows = (await read<MailRow[]>(staff, 'staff_read', 'record_mail', of)) ?? [];
  return rows.length === 0 ? [] : [{ t: 'card', title: MAIL_FROM_THEM, blocks: rows.flatMap((m): DBlock[] => [text(`${stop(when(m.at))} ${m.subject || 'No subject'}`), text(m.body), ...(mailNote(m) ? [text(mailNote(m)!, false, 'warn')] : []),
    ...(m.lead_id ? [{ t: 'links' as const, items: [{ label: 'Open the request to answer it', path: `/staff/leads/${m.lead_id}` }] }] : [])]) }];
}
