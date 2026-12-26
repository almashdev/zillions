import { agentRoute } from '@almash/kit/agents';
import { askedIn, siteAnswer } from '@almash/kit/chat';
import { zillionsChat } from '@/features/chat/brand';
import { call } from '@/server/db';
import { siteAi } from '@/server/site-ai';

// The role agents' one address (REQ-050, kit 0.56.0): each runner step as {op, args} with the agent's own key. The database checks the
// key and every rule (app.agent_op, 0104); only the key's SHA-256 reaches it.
export const dynamic = 'force-dynamic';
export const POST = agentRoute((hash, op, args) => call('agent_op', hash, op, args as never), {}, undefined,
  // before an agent starts: the site's own code, then its AI, answer a form, an email or a message when the facts hold the answer (REQ-142)
  async ({ record }) => { const text = askedIn(record); return text ? siteAnswer(zillionsChat, siteAi(), { text }) : null; });
