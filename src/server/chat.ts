import 'server-only';
import { createHash } from 'node:crypto';
import { codeThenAi, siteAnswer, visitorAction, type BrandChat, type ChatDb, type StaffDb, type VisitorDeps } from '@almash/kit/chat';
import { cached, call } from './db';
import type { Customer } from './session';
import { siteAi } from './site-ai';
import { zillionsChat } from '@/features/chat/brand';
import { asksMyOrder, ordersAsked, orderWords, type ChatOrder } from '@/features/chat/my-order';
import type { Progress } from '@/lib/order-steps';
import { isoDay } from '@almash/kit/time';
import { checkoutProvider } from './checkout';
import { myOrders } from './my-orders';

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
/** The assistant with what our people tell customers and an Admin let the website say (app.site_knowledge, REQ-162). Without it, it says what it always did. */
export async function brandChat(): Promise<BrandChat> {
  return { ...zillionsChat, known: await cached('site_knowledge', 60_000, () => call<NonNullable<BrandChat['known']>>('site_knowledge')).catch(() => []) };
}
const GREETING = 'Hi, I am the Zillions assistant. Ask about products, prices or shipping, or ask for a person any time.';

/** The visitor side: the assistant answers in plain code (kit rulesAgent, REQ-086), then through the website's AI (REQ-142); what neither can answer goes to an agent or a person. */
export const visitorDeps: VisitorDeps = {
  db: chatDb,
  greeting: () => GREETING,
  choices: () => ['What can you print on?', 'Is there a minimum order?', 'How long does an order take?'],
  // while the chat waits for a person, a question the site already answers in words is answered at once
  known: async (st, text) => siteAnswer(await brandChat(), siteAi(), { text, history: st.history, waits: true }),
  answer: async (st, text) => codeThenAi(await brandChat(), siteAi(), { history: st.history, text, liked: st.liked, passed: st.passed, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone })
};

/** The visitor side for a signed-in customer: "where is my order?" is answered from their own orders, before anything else and also while the chat waits for a person. */
const depsOf = (me: Customer): VisitorDeps => {
  const mine = async (text: string): Promise<string | null> => {
    if (!asksMyOrder(text)) return null;
    try {
      const about = ordersAsked(text, await myOrders<ChatOrder>(me.id), isoDay()), eTransfer = checkoutProvider() === 'off';
      if (!about.length) return null;
      const lines = await Promise.all(about.map(async (o) => orderWords(o, await call<Progress>('order_progress', o.token), eTransfer)));
      return `${lines.join('\n')}\nEvery step is under Your orders in your account. Ask for a person any time.`;
    } catch { return null; }   // the assistant and a person answer, as before
  };
  return { ...visitorDeps,
    known: async (st, text) => { const reply = await mine(text); return reply ? { topic: 'Where is my order?', reply } : visitorDeps.known!(st, text); },
    answer: async (st, text) => { const reply = await mine(text); return reply ? { ok: true, reply, model: 'rules', usage: { inputTokens: 0, outputTokens: 0 }, meta: { tools: [], faq: 'Where is my order?' } } : visitorDeps.answer(st, text); }
  };
};

/** A signed-in customer's chat carries who they are: the desk sees a name, nobody asks them for an email they gave, and it stands with their orders in the staff inbox.
 *  It answers only to them. The key stays in the browser when the session ends: whoever comes next hears "not found", and the page lets go of the key. */
export async function customerChat(b: J, me: Customer | null): Promise<J> {
  if (b.token && !(await call<boolean>('chat_open_to', String(b.token), me?.id ?? null))) {
    if (b.action !== 'open') return { ok: false, error: 'not_found' };
    b = { ...b, token: undefined };   // a new chat, not theirs
  }
  if (!me || (b.action !== 'open' && b.action !== 'send')) return visitorAction(visitorDeps, b);
  // a chat is answered also when this note fails: then staff are asked who it is, as for a visitor
  const mine = async (token: unknown) => { if (typeof token !== 'string' || !token) return false; return call('chat_mine', token, me.id).then(() => true, () => false); };
  if (b.action === 'send') return visitorAction(await mine(b.token) ? depsOf(me) : visitorDeps, b);   // not noted as theirs: no word about their orders in it
  const r = await visitorAction(visitorDeps, { ...b, name: me.name, email: me.email });
  await mine(r.token);
  return r;
}
