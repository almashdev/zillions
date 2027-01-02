import { stop } from '@almash/kit/time';
import 'server-only';
import { MAIL_ANSWER, MAIL_FROM_THEM, mailNote, mailOpen, type MailRow } from '@/features/staff/record-mail';
import type { DBlock } from '@/features/mobile/desk';
import type { Staff } from '@/server/session';
import { read, text, when } from './kit';

/** What the customer wrote by email, about an order, under its Email card (src/features/staff/RecordMail.tsx). */
export async function mailCard(staff: Staff, order: string): Promise<DBlock[]> {
  const rows = (await read<MailRow[]>(staff, 'staff_read', 'record_mail', { order })) ?? [];
  return rows.length === 0 ? [] : [{ t: 'card', title: MAIL_FROM_THEM, blocks: rows.flatMap((m): DBlock[] => [text(`${stop(when(m.at))} ${m.subject || 'No subject'}`), text(m.body), ...(mailNote(m) ? [text(mailNote(m)!, false, 'warn')] : []),
    ...(m.c ? [{ t: 'links' as const, items: [{ label: MAIL_ANSWER, path: mailOpen(m.c) }] }] : [])]) }];
}
