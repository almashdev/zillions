import { createElement } from 'react';
import type { Slice } from './types';
import { StaffDesk } from '../screens/StaffDesk';
import { StaffReturn } from '../screens/StaffReturn';
import { Menu, Work } from '../desk/Menu';

// The staff portal (REQ-094): every /staff page is a desk the server describes (src/server/mobile/desks), drawn by
// src/desk. The tabs are the same for every function; Work and Menu list what the role opens (from GET /staff/me).

export const staffSlice: Slice = {
  routes: [
    { pattern: '/staff/app-return', screen: 'StaffReturn' },
    { pattern: '/staff', screen: 'StaffDesk' },
    { pattern: '/staff/*', screen: 'StaffDesk' }
  ],
  screens: { StaffDesk, StaffReturn },
  portals: [{ id: 'staff', label: 'Staff', role: 'staff', tabs: [
    { id: 'today', label: 'Today', address: '/staff' },
    { id: 'work', label: 'Work', render: () => createElement(Work) },
    { id: 'alerts', label: 'Alerts', address: '/staff/alerts' },
    { id: 'menu', label: 'Menu', render: () => createElement(Menu) }
  ] }]
};
