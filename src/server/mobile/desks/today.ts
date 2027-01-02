import { longDay } from '@/lib/clock';
import 'server-only';
import { NO_DASH, topAlerts, type Dash, type Todo } from '@/features/staff/today';
import type { Builder } from './kit';
import { act, cad, read, row, text, when } from './kit';

// src/app/staff/page.tsx
const todo = (t: Todo) => row(t.id, t.title, { detail: [t.detail, t.due ? `${t.late ? 'Late, due' : 'Due'} ${longDay(t.due)}` : null].filter(Boolean).join(' ') || undefined, badge: t.late || t.priority === 1 ? { text: t.late ? 'Late' : 'Now', tone: 'bad' } : undefined, path: t.url ?? undefined,
  acts: [...(t.may_done ? [act('todo_act', 'Done', { fields: { id: t.id, do: 'done' }, done: 'Done.', quiet: true })] : []), act('todo_act', 'Tomorrow', { fields: { id: t.id, do: 'later' }, done: 'Back tomorrow at 8.', quiet: true })] });
export const today: Builder = async ({ staff, path }) => {
  const got = await read<Dash>(staff, 'staff_read', 'dashboard').catch(() => null);
  const d = got ?? NO_DASH, money = staff.role === 'admin' || staff.role === 'finance';
  return {
    path, title: 'Today', kicker: `${staff.name}, ${staff.role}`, live: ['orders', 'leads', 'alerts', 'money', 'fulfilment', 'claims', 'quotes'],
    blocks: [
      ...(got ? [] : [text('Today did not load this time. The page tries again in a moment.', false, 'warn' as const)]),
      ...(d.queues.length ? [{ t: 'tiles' as const, items: d.queues.map((q) => ({ k: q.k, v: String(q.n), path: q.url, warn: q.now })) }] : []),
      { t: 'list', title: 'To do', empty: d.queues.length ? 'Nothing with your name on it. Start with the boxes above.' : 'Nothing needs you right now.', rows: d.todos.map(todo) },
      ...(d.hot.length ? [{ t: 'list' as const, title: 'Hottest leads', empty: '', rows: d.hot.map((l) => row(l.id, l.name, { detail: `${l.heat.why.join('. ')}. ${l.owner_name ? `With ${l.owner_name}.` : 'No owner.'}`, trailing: l.value_cents ? cad(l.value_cents) : undefined, path: `/staff/leads/${l.id}` })) }] : []),
      { t: 'list', title: 'Alerts', empty: 'No new alert.', rows: topAlerts(d.alerts).map((a) => row(a.id, a.n > 1 ? `${a.title} (${a.n})` : a.title, { detail: `${a.n > 1 ? 'Newest' : a.body ?? ''} ${when(a.created_at)}`.trim(), path: a.n > 1 ? '/staff/alerts' : a.url, badge: a.tier === 'urgent' ? { text: 'Urgent', tone: 'bad' } : undefined })) },
      ...(d.alerts.length ? [{ t: 'buttons' as const, acts: [act('alert_read_all', 'Mark all as read', { done: 'All marked as read.', quiet: true })] }, { t: 'links' as const, items: [{ label: 'All alerts', path: '/staff/alerts' }] }] : []),
      text(`Paid today: ${d.orders_today} ${d.orders_today === 1 ? 'order' : 'orders'}${money ? `, ${cad(d.paid_today_cents)}` : ''}. In production: ${d.orders_open}.${staff.role === 'admin' ? ` Emails: ${d.emails_queued} waiting, ${d.emails_failed} failed this week.` : ''}`, true)
    ]
  };
};
