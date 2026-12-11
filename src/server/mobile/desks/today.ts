import 'server-only';
import type { Builder } from './kit';
import { act, cad, read, row, text, when } from './kit';

interface Dash { orders_open: number; orders_today: number; paid_today_cents: number; leads_new: number; leads_unassigned: number; emails_queued: number; emails_failed: number;
  alerts: Array<{ id: string; title: string; body: string | null; url: string; tier: string; created_at: string }> }

// src/app/staff/page.tsx
export const today: Builder = async ({ staff, path }) => {
  const got = await read<Dash>(staff, 'staff_read', 'dashboard').catch(() => null);
  const d: Dash = got ?? { orders_open: 0, orders_today: 0, paid_today_cents: 0, leads_new: 0, leads_unassigned: 0, emails_queued: 0, emails_failed: 0, alerts: [] };
  return {
    path, title: 'Today', kicker: `${staff.name}, ${staff.role}`, purpose: 'What needs you now: orders, leads and alerts. It updates by itself.', live: ['orders', 'leads', 'alerts', 'money'],
    blocks: [
      ...(got ? [] : [text('Today did not load this time. The page tries again in a moment.', false, 'warn' as const)]),
      { t: 'tiles', items: [
        { k: 'Orders in production', v: String(d.orders_open), path: '/staff/orders?status=in_production' },
        { k: 'Paid today', v: String(d.orders_today), sub: cad(d.paid_today_cents), path: '/staff/orders' },
        { k: 'New leads', v: String(d.leads_new), path: '/staff/leads?status=new' },
        { k: 'Leads with no owner', v: String(d.leads_unassigned), path: '/staff/leads', warn: d.leads_unassigned > 0 }] },
      { t: 'list', title: 'Alerts', empty: 'Nothing needs you right now.', rows: d.alerts.map((a) => row(a.id, a.title, { detail: `${a.body ?? ''} ${when(a.created_at)}`.trim(), path: a.url, acts: [act('alert_read', 'Mark as read', { fields: { id: a.id }, done: 'Marked as read.', quiet: true })] })) },
      text(`Email queue: ${d.emails_queued} waiting, ${d.emails_failed} failed in the last 7 days.`, true)
    ]
  };
};
