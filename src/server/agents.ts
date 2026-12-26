import 'server-only';
import type { AgentOverview } from '@almash/kit/agents';
import { call, dbMessage } from './db';

// The Agents page (REQ-050): one read and one write for the site and the app. The database decides who sees and does what.
export const DONE: Record<string, string> = { ask: 'Your request is in the list. The agent starts within a few minutes.', cancel: 'Cancelled.', retry: 'It runs again within a few minutes.', switch: 'Saved.', note: 'Instructions saved.', undo: 'Undone. The record is as it was before.' };
export const agentOverview = (staffId: string) => call<AgentOverview>('agent_overview', staffId);
/** A refusal as a plain sentence: the kit's functions raise theirs with P0001. */
export const agentMessage = (e: unknown) => ((e as { code?: string })?.code === 'P0001' && (e as Error).message) || dbMessage(e);
export async function agentDo(staffId: string, a: { action: string; p: Record<string, unknown> }): Promise<string> {
  await call('agent_desk_do', staffId, a.action, a.p);
  return DONE[a.action] ?? 'Saved.';
}
