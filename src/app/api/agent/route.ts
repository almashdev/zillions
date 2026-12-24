import { agentRoute } from '@almash/kit/agents';
import { call } from '@/server/db';

// The role agents' one address (REQ-050, kit 0.53.0): each runner step as {op, args} with the agent's own key. The database checks the
// key and every rule (app.agent_op, 0104); only the key's SHA-256 reaches it.
export const dynamic = 'force-dynamic';
export const POST = agentRoute((hash, op, args) => call('agent_op', hash, op, args as never));
