import '@almash/kit/agents/agents.css';
import { cookies } from 'next/headers';
import { AgentsPanel } from '@almash/kit/agents/view';
import { PageHead } from '@/features/staff/kit';
import { agentOverview } from '@/server/agents';
import { agentsDo } from './actions';
import { NOTICE } from './notice';

/** The Agents page of the Admin and the staff portal (REQ-050): the database gives an Admin every agent and staff their own role's. */
export async function AgentsPage({ staffId, kicker }: { staffId: string; kicker?: string }) {
  const [d, jar] = await Promise.all([agentOverview(staffId), cookies()]);
  let notice: { text: string; bad?: boolean } | null = null;
  try { notice = JSON.parse(jar.get(NOTICE)?.value ?? 'null'); } catch { /* not ours */ }
  return (
    <>
      <PageHead title="Agents" kicker={kicker} purpose="Ask the agent of a role to do a piece of work, and see what it did." />
      <AgentsPanel d={d} act={agentsDo} notice={notice} />
    </>
  );
}
