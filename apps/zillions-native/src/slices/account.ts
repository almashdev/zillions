import { createElement } from 'react';
import type { Slice } from './types';
import { Orders } from '../screens/Orders';
import { Order } from '../screens/Order';
import { Updates } from '../screens/Updates';
import { Rewards } from '../screens/Rewards';
import { Settings } from '../screens/Settings';
import { SignIn } from '../screens/SignIn';
import { Profile } from '../screens/Profile';
import { ConfirmEmail } from '../screens/ConfirmEmail';
import { DeleteAccount } from '../screens/DeleteAccount';
import { Guide } from '../screens/Guide';
import { SignDoc } from '../screens/SignDoc';
import { useGo } from '../nav';

const AccountOrders = () => { const go = useGo(); return createElement(Orders, { open: (n: string) => go(`/account/orders/${n}`) }); };
const AccountOrder = ({ number }: { number: string }) => createElement(Order, { number });

export const accountSlice: Slice = {
  routes: [
    { pattern: '/account/orders/:number', screen: 'AccountOrder' },
    { pattern: '/account/orders', screen: 'AccountOrders' },
    { pattern: '/account/updates', screen: 'Updates' },
    { pattern: '/account/rewards', screen: 'Rewards' },
    { pattern: '/account/notifications', screen: 'AccountSettings' },
    { pattern: '/account/profile', screen: 'Profile' },
    { pattern: '/account/email', screen: 'ConfirmEmail' },
    { pattern: '/account/guide', screen: 'Guide' },
    { pattern: '/sign/:token', screen: 'SignDoc' },
    { pattern: '/account/delete', screen: 'DeleteAccount' },
    { pattern: '/account', screen: 'AccountOrders' },
    { pattern: '/account/login', screen: 'AccountLogin' }
  ],
  screens: { AccountOrders, AccountOrder, Updates, Rewards, AccountSettings: Settings, AccountLogin: SignIn, Profile, ConfirmEmail, Guide, SignDoc, DeleteAccount },
  portals: [{
    id: 'account', label: 'Account', role: 'customer',
    tabs: [
      { id: 'orders', label: 'Orders', address: '/account/orders' },
      { id: 'updates', label: 'Updates', address: '/account/updates' },
      { id: 'rewards', label: 'Rewards', address: '/account/rewards' },
      { id: 'profile', label: 'Profile', address: '/account/profile' },
      { id: 'settings', label: 'Settings', address: '/account/notifications' }
    ]
  }]
};
