import { AgentsPage } from '@/features/agents/AgentsPage';
import { needStaff } from '@/features/staff/need';

export const metadata = { title: 'Agents' };
export default async function StaffAgents() { return <AgentsPage staffId={(await needStaff()).id} />; }
