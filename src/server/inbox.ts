import 'server-only';
import { inboxAction } from '@almash/kit/inbox';
import { staffChatDb } from './chat';
import { dbMessage } from './db';
import { investorDeps } from './investor';
import { door, type Staff } from './session';

/** The subject of a first email from the inbox. */
export const INBOX_SUBJECT = 'Your message to Zillions';
/** One request to the inbox (0226, kit inbox), from the website and from the app: the database decides what this person sees and may do. */
export const staffInbox = (staff: Staff, body: Record<string, unknown>): Promise<Record<string, unknown>> =>
  inboxAction({
    by: staff.id, chat: staffChatDb, refusal: dbMessage,
    read: (p) => door(staff, 'staff_read', 'inbox', p), act: (p) => door(staff, 'staff_do', 'inbox', p),
    email: { brand: investorDeps().brand, from: staff.name, send: (p) => door(staff, 'staff_do', 'lead_email', p) }
  }, body);
