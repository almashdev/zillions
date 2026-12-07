import { createElement } from 'react';
import type { Slice } from './types';
import { Routed } from '../Routed';
import { Page } from '../screens/Page';

// Public pages that need no screen of their own: the reader draws them from the site (GET /screen). Pages with forms,
// carts or tools list their own routes in src/slices/commerce.ts and come before this one.
export const publicSlice: Slice = {
  routes: [{ pattern: '/', screen: 'Page' }],
  screens: { Page },
  portals: [{
    id: 'shop', label: 'Shop', role: 'public',
    tabs: [
      { id: 'home', label: 'Home', render: () => createElement(Routed, { address: '/' }) },
      { id: 'catalog', label: 'Catalogue', render: () => createElement(Routed, { address: '/catalog' }) },
      { id: 'services', label: 'Services', render: () => createElement(Routed, { address: '/services' }) },
      { id: 'quote', label: 'Quote', render: () => createElement(Routed, { address: '/quote' }) },
      { id: 'more', label: 'More', render: () => createElement(Routed, { address: '/about' }) }
    ]
  }]
};
