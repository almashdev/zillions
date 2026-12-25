import { AgentsPage } from '@/features/agents/AgentsPage';
import { requireLearnAdmin } from '@/features/learn/server';

export const metadata = { title: 'Agents', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
export default async function AdminAgents() { return <AgentsPage staffId={(await requireLearnAdmin()).id} kicker="Admin" />; }
