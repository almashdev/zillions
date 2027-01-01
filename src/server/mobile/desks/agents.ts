import { stop } from '@almash/kit/time';
import 'server-only';
import { agentState, changeLines, SOURCE_WORDS, STATUS_WORDS, toolWords } from '@almash/kit/agents';
import { agentOverview } from '../../agents';
import type { Builder } from './kit';
import { act, input, row, when } from './kit';

// Agents (src/features/agents/AgentsPage.tsx, REQ-050): the same page for the Admin and the staff menu. The database gives an
// Admin every agent and staff the agent of their own role.
export const agents: Builder = async ({ staff, path }) => {
  const d = await agentOverview(staff.id), on = d.roles.filter((r) => r.enabled);
  const label = (role: string) => d.roles.find((r) => r.role === role)?.label ?? role;
  return { path, title: 'Agents', kicker: d.admin ? 'Admin' : undefined, up: d.admin ? '/admin' : '/staff', purpose: 'Ask the agent of a role to do a piece of work, and see what it did.', blocks: [
    ...(on.length ? [{ t: 'form' as const, title: 'Ask an agent', act: act('agents_do', 'Ask', { fields: { action: 'ask' }, inputs: [
      input('role', 'Agent', { kind: 'select', required: true, value: on[0]!.role, options: on.map((r) => ({ value: r.role, label: r.label })) }),
      input('title', 'What should it do', { required: true, max: 200 }), input('detail', 'Details (optional)', { kind: 'long', max: 4000 })] }) }] : []),
    { t: 'list', title: 'The agents', empty: 'No agent is set up.', rows: d.roles.map((r) => row(r.role, r.label, {
      badge: { text: r.enabled ? 'On' : 'Off', tone: r.enabled && r.academy.trained ? 'ok' : 'warn' },
      detail: `${agentState(r)}. Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`,
      acts: d.admin ? [
        ...(r.enabled || (r.has_key && r.academy.trained) ? [act('agents_do', r.enabled ? 'Switch off' : 'Switch on', { fields: { action: 'switch', role: r.role, on: String(!r.enabled) } })] : []),
        act('agents_do', 'Save instructions', { fields: { action: 'note', role: r.role }, quiet: true, inputs: [input('note', `Extra instructions for the ${r.label} agent`, { kind: 'long', max: 2000, value: r.note ?? '' })] })] : undefined })) },
    ...(d.admin && d.did ? [{ t: 'list' as const, title: 'What the agents changed', empty: 'No changes yet.', rows: d.did.map((c) => row(`did-${c.id}`, `${toolWords(c.tool)}${c.label ? `: ${c.label}` : ''}`, {
      detail: [`${label(c.role)}, ${when(c.at)}, ${c.number}.`, ...changeLines(c, when).map((x) => `${x}.`), c.undone ? `Undone${c.undone.by ? ` by ${c.undone.by}` : ''}, ${stop(when(c.undone.at))}` : c.why ? `No undo: ${c.why.charAt(0).toLowerCase()}${c.why.slice(1)}.` : ''].filter(Boolean).join(' '),
      ...(c.path ? { path: c.path } : {}),
      acts: c.undone || c.why ? undefined : [act('agents_do', 'Undo', { fields: { action: 'undo', id: c.id }, quiet: true, confirm: 'This puts back what it was before.' })] })) }] : []),
    { t: 'list', title: d.admin ? 'What the agents did' : 'Your requests, and what your agent gave to a person', empty: 'Nothing yet.', rows: d.items.map((i) => row(i.id, i.title, {
      badge: { text: STATUS_WORDS[i.status], tone: i.status === 'done' ? 'ok' : i.status === 'failed' || i.status === 'handed_back' ? 'bad' : 'warn' },
      detail: [`${i.number}, ${label(i.role)}, ${SOURCE_WORDS[i.source]}${i.asked_by ? ` (${i.asked_by})` : ''}, ${stop(when(i.finished_at ?? i.created_at))}`, i.outcome].filter(Boolean).join(' '),
      acts: [...(i.status === 'queued' || i.status === 'running' ? [act('agents_do', 'Cancel', { fields: { action: 'cancel', id: i.id }, quiet: true })] : []),
        ...(d.admin && (i.status === 'failed' || i.status === 'handed_back') ? [act('agents_do', 'Run again', { fields: { action: 'retry', id: i.id }, quiet: true })] : [])] })) }
  ] };
};
