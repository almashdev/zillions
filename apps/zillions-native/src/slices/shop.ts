import type { Slice } from './types';
import { ShopHome } from '../screens/ShopHome';
import { ShopJob } from '../screens/ShopJob';
import { ShopAgreement } from '../screens/ShopAgreement';
import { ShopDocuments } from '../screens/ShopDocuments';
import { ShopStatements } from '../screens/ShopStatements';
import { ShopStatement } from '../screens/ShopStatement';
import { ShopReferrals } from '../screens/ShopReferrals';
import { ShopProfile } from '../screens/ShopProfile';
import { ShopStore } from '../screens/ShopStore';
import { ShopPayouts } from '../screens/ShopPayouts';
import { SignDoc } from '../screens/SignDoc';
import { Guide } from '../screens/Guide';

// The print shop (supplier) portal: a customer sign-in whose email is on a shop's member list (the roles come from /me).
export const shopSlice: Slice = {
  routes: [
    { pattern: '/shop/jobs/:id', screen: 'ShopJob' },
    { pattern: '/shop/statements/:id', screen: 'ShopStatement' },
    { pattern: '/shop/statements', screen: 'ShopStatements' },
    { pattern: '/shop/agreement/:token', screen: 'SignDoc' },
    { pattern: '/shop/agreement', screen: 'ShopAgreement' },
    { pattern: '/shop/documents', screen: 'ShopDocuments' },
    { pattern: '/shop/referrals', screen: 'ShopReferrals' },
    { pattern: '/shop/profile', screen: 'ShopProfile' },
    { pattern: '/shop/store', screen: 'ShopStore' },
    { pattern: '/shop/payouts', screen: 'ShopPayouts' },
    { pattern: '/shop/guide', screen: 'Guide' },
    { pattern: '/shop', screen: 'ShopHome' }
  ],
  screens: { ShopHome, ShopJob, ShopAgreement, ShopDocuments, ShopStatements, ShopStatement, ShopReferrals, ShopProfile, ShopStore, ShopPayouts, SignDoc, Guide },
  portals: [{
    id: 'shop-portal', label: 'Print shop', role: 'shop',
    tabs: [
      { id: 'jobs', label: 'Jobs', address: '/shop' },
      { id: 'pay', label: 'Payments', address: '/shop/payouts' },
      { id: 'statements', label: 'Statements', address: '/shop/statements' },
      { id: 'store', label: 'Store', address: '/shop/store' },
      { id: 'profile', label: 'Profile', address: '/shop/profile' }
    ]
  }]
};
