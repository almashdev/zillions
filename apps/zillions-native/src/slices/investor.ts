import { createElement } from 'react';
import type { Slice } from './types';
import { Routed } from '../Routed';
import { InvestorHome } from '../screens/InvestorHome';
import { InvestorSignIn } from '../screens/InvestorSignIn';
import { InvestorLink } from '../screens/InvestorLink';
import { InvestorDocuments } from '../screens/InvestorDocuments';
import { InvestorUpdates } from '../screens/InvestorUpdates';
import { InvestorPage } from '../screens/InvestorPage';
import { SignDoc } from '../screens/SignDoc';

// The investor portal: its own bearer session (the investor's emailed link), separate from the customer's.
export const investorSlice: Slice = {
  routes: [
    { pattern: '/investor/sign-in', screen: 'InvestorSignIn' },
    { pattern: '/investor/documents', screen: 'InvestorDocuments' },
    { pattern: '/investor/updates', screen: 'InvestorUpdates' },
    { pattern: '/investor/sign/:token', screen: 'SignDoc' },
    { pattern: '/investor/in/:token', screen: 'InvestorLink' },
    { pattern: '/investor/:token', screen: 'InvestorPage' },
    { pattern: '/investor', screen: 'InvestorHome' }
  ],
  screens: { InvestorHome, InvestorSignIn, InvestorLink, InvestorDocuments, InvestorUpdates, InvestorPage, SignDoc },
  portals: [{
    id: 'investor-portal', label: 'Investor', role: 'investor',
    tabs: [
      { id: 'home', label: 'Dashboard', render: () => createElement(Routed, { address: '/investor' }) },
      { id: 'docs', label: 'Documents', render: () => createElement(Routed, { address: '/investor/documents' }) },
      { id: 'updates', label: 'Updates', render: () => createElement(Routed, { address: '/investor/updates' }) }
    ]
  }]
};
