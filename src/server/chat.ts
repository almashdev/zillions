import 'server-only';
import { createHash } from 'node:crypto';
import { codeThenAi, siteAnswer, visitorAction, type ChatDb, type StaffDb, type VisitorDeps } from '@almash/kit/chat';
import { call } from './db';
import { siteAi } from './site-ai';
import { zillionsChat } from '@/features/chat/brand';

type J = Record<string, unknown>;
// The kit's chat on this business's database: every call is one function of migration 0068, as the site's own role.
export const chatDb: ChatDb = {
  open: (p) => call<J>('chat_open', p), poll: (t, after) => call<J>('chat_poll', t, after), typing: (t) => call<boolean>('chat_typing', t),
  visitorMessage: (t, b) => call<J>('chat_visitor_message', t, b), aiReply: (t, p) => call<J>('chat_ai_reply', t, p),
  handoff: (t, r, m) => call<J>('chat_handoff', t, r, m ?? null), contact: (t, p) => call<J>('chat_contact', t, p), staffNote: (t, n) => call<J>('chat_staff_note', t, n),
  taste: (t, p) => call<J>('chat_taste_set', t, p)
};
export const staffChatDb: StaffDb = {
  inbox: (by, p) => call<J>('chat_inbox', by, p), counts: (by) => call<J>('chat_counts', by), thread: (by, p) => call<J>('chat_thread', by, p), act: (by, a, p) => call<J>('chat_staff_do', by, a, p),
  // the visitor has left the page: each answer goes to the email they gave (REQ-035). A second press of the same words within ten minutes sends one.
  away: (m) => call('email_enqueue', 'customer_chat_reply', m.email, { first_name: m.name?.split(' ')[0] ?? '', message: m.body }, 'transactional', `${m.once}:${createHash('sha256').update(m.body).digest('hex').slice(0, 16)}`)
};
const GREETING = 'Hi, I am the Zillions assistant. Ask about products, prices or shipping, or ask for a person any time.';

/** The visitor side: the assistant answers in plain code (kit rulesAgent, REQ-086), then through the website's AI (REQ-142); what neither can answer goes to an agent or a person. */
export const visitorDeps: VisitorDeps = {
  db: chatDb,
  greeting: () => GREETING,
  choices: () => ['What can you print on?', 'Is there a minimum order?', 'How long does an order take?'],
  // while the chat waits for a person, a question the site already answers in words is answered at once
  known: (st, text) => siteAnswer(zillionsChat, siteAi(), { text, history: st.history, waits: true }),
  answer: (st, text) => codeThenAi(zillionsChat, siteAi(), { history: st.history, text, liked: st.liked, passed: st.passed, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone })
};

/** One visitor request. `client` is the proven address of the signed-in customer: a chat they open is theirs, with the name of their record, whatever the page sent.
 *  A customer's chat answers only to that customer, signed in (0226): anybody else with its key hears "not found", and the page lets go of the key. */
export async function chatVisitor(body: J, client: string | null): Promise<J> {
  const opens = body.action === 'open' || body.action === 'hello';
  if (body.token && !opens && !(await call<boolean>('chat_mine', { token: String(body.token), client }).catch(() => false))) return { ok: false, error: 'not_found' };
  const open: ChatDb['open'] = (p) => chatDb.open((client ? { ...p, name: undefined, email: undefined, phone: undefined, client } : p) as never);
  return (await visitorAction({ ...visitorDeps, db: { ...chatDb, open } }, body)) as J;
}
