import type { Slice } from './types';
import { StaffDesk } from '../screens/StaffDesk';
import { StaffRestore } from '../screens/StaffRestore';

// The Admin portal (REQ-094): every /admin page is a desk the server describes (src/server/mobile/desks/admin.ts), drawn by
// the same src/desk as the staff pages. It shows for a staff token whose role is admin (src/staff-state.ts staffRoles).
// /staff-restore is the paused staff member's page (the site's src/app/staff-restore).

export const adminSlice: Slice = {
  routes: [
    { pattern: '/staff-restore', screen: 'StaffRestore' },
    { pattern: '/admin', screen: 'StaffDesk' },
    { pattern: '/admin/*', screen: 'StaffDesk' }
  ],
  screens: { StaffRestore, StaffDesk },
  portals: [{ id: 'admin', label: 'Admin', role: 'admin', tabs: [
    { id: 'admin', label: 'Admin', address: '/admin' },
    { id: 'settings', label: 'Settings', address: '/admin/settings' },
    { id: 'audit', label: 'Audit', address: '/admin/audit' },
    { id: 'server', label: 'Server', address: '/admin/ops' }
  ] }]
};
