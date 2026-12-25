import 'server-only';
import type { Builder } from './kit';
import { act, closed, read, row, when } from './kit';

interface Row { id: string; title: string; body: string | null; url: string; tier: string; grp: string; created_at: string; read_at: string | null }

// src/app/staff/alerts/page.tsx
export const alerts: Builder = async ({ staff, path, query }) => {
  const show = query.get('show') === 'all' ? 'all' : 'unread';
  const d = await read<{ unread: number; urgent: number; rows: Row[] }>(staff, 'staff_read', 'alerts_desk', { show });
  if (!d) return closed(path, 'Alerts');
  const back = show === 'all' ? { path: '/staff/alerts' } : {};   // the counts lead to the unread list, not to the page they stand on
  return {
    path, title: 'Alerts', purpose: 'Everything the system raised for you, newest first. Urgent ones also reach your phone. It updates by itself.', live: ['alerts'], up: '/staff',
    chips: [{ label: 'Unread', path: '/staff/alerts', on: show === 'unread' }, { label: 'All', path: '/staff/alerts?show=all', on: show === 'all' }],
    blocks: [
      { t: 'tiles', items: [{ k: 'Unread', v: String(d.unread), ...back }, { k: 'Urgent and unread', v: String(d.urgent), ...back, warn: d.urgent > 0 }] },
      ...(d.unread > 0 ? [{ t: 'buttons' as const, acts: [act('alert_read_all', 'Mark all as read', { done: 'All marked as read.', quiet: true })] }] : []),
      { t: 'list', empty: show === 'all' ? 'No alerts yet.' : 'Nothing needs you right now.', rows: d.rows.map((a) => row(a.id, a.title, {
        detail: `${a.body ?? ''} ${when(a.created_at)}`.trim(), path: a.url, badge: a.tier === 'urgent' ? { text: 'Urgent', tone: 'bad' } : a.read_at ? { text: 'Read', tone: 'accent' } : undefined,
        acts: a.read_at ? undefined : [act('alert_read', 'Mark as read', { fields: { id: a.id }, done: 'Marked as read.', quiet: true })] })) }
    ]
  };
};
