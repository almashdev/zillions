import { createElement } from 'react';
import type { Slice } from './types';
import { StaffDesk } from '../screens/StaffDesk';
import { StaffRestore } from '../screens/StaffRestore';
import { Routed } from '../Routed';

// The Admin portal (REQ-094): every /admin page is a desk the server describes (src/server/mobile/desks/admin.ts), drawn by
// the same src/desk as the staff pages. It shows for a staff token whose role is admin (src/staff-state.ts staffRoles).
// /staff-restore is the paused staff member's page (the site's src/app/staff-restore).
const at = (address: string) => () => createElement(Routed, { address });

export const adminSlice: Slice = {
  routes: [
    { pattern: '/staff-restore', screen: 'StaffRestore' },
    { pattern: '/admin', screen: 'StaffDesk' },
    { pattern: '/admin/*', screen: 'StaffDesk' }
  ],
  screens: { StaffRestore, StaffDesk },
  portals: [{ id: 'admin', label: 'Admin', role: 'admin', tabs: [
    { id: 'admin', label: 'Admin', render: at('/admin') },
    { id: 'settings', label: 'Settings', render: at('/admin/settings') },
    { id: 'audit', label: 'Audit', render: at('/admin/audit') },
    { id: 'server', label: 'Server', render: at('/admin/ops') }
  ] }]
};
