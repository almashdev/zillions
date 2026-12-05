import 'server-only';
import { localModel, runAgent, STEP_SCHEMA, type ChatDb, type StaffDb, type VisitorDeps } from '@almash/kit/chat';
import { call } from './db';
import { env } from './env';
import { zillionsChat } from '@/features/chat/brand';

type J = Record<string, unknown>;
// The kit's chat on this business's database: every call is one function of migration 0068, as the site's own role.
export const chatDb: ChatDb = {
  open: (p) => call<J>('chat_open', p), poll: (t, after) => call<J>('chat_poll', t, after), typing: (t) => call<boolean>('chat_typing', t),
  visitorMessage: (t, b) => call<J>('chat_visitor_message', t, b), aiReply: (t, p) => call<J>('chat_ai_reply', t, p),
  handoff: (t, r, m) => call<J>('chat_handoff', t, r, m ?? null), contact: (t, p) => call<J>('chat_contact', t, p), staffNote: (t, n) => call<J>('chat_staff_note', t, n)
};
export const staffChatDb: StaffDb = {
  inbox: (by, p) => call<J>('chat_inbox', by, p), counts: (by) => call<J>('chat_counts', by), thread: (by, p) => call<J>('chat_thread', by, p), act: (by, a, p) => call<J>('chat_staff_do', by, a, p)
};
const GREETING = 'Hi, I am the Zillions assistant. Ask about products, prices or shipping, or ask for a person any time.';

/** The visitor side: the assistant runs on the server's own model (Ollama). Without a model address every message hands over to a person. */
export const visitorDeps: VisitorDeps = {
  db: chatDb,
  greeting: () => GREETING,
  answer: (st, text) => {
    const model = env.llmUrl ? localModel({ base: env.llmUrl, model: env.llmModel, schema: STEP_SCHEMA as unknown as Record<string, unknown> })
      : async () => ({ ok: false as const, reason: 'unavailable' as const, message: 'The local model is not set up' });
    return runAgent(zillionsChat, model, { history: st.history, text, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone });
  }
};
