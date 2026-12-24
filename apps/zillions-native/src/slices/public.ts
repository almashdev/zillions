import { createElement } from 'react';
import type { Slice } from './types';
import { Page } from '../screens/Page';
import { More } from '../screens/More';

// Public pages that need no screen of their own: the reader draws them from the site (GET /screen). Pages with forms,
// carts or tools list their own routes in src/slices/commerce.ts and come before this one.
export const publicSlice: Slice = {
  routes: [{ pattern: '/', screen: 'Page' }],
  screens: { Page },
  portals: [{
    id: 'shop', label: 'Shop', role: 'public',
    tabs: [
      { id: 'home', label: 'Home', address: '/' },
      { id: 'catalog', label: 'Catalogue', address: '/catalog' },
      { id: 'quote', label: 'Quote', address: '/quote' },
      { id: 'cart', label: 'Cart', address: '/cart' },
      { id: 'more', label: 'More', render: () => createElement(More) }
    ]
  }]
};
