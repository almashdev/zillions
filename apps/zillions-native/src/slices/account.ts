import { createElement } from 'react';
import { Routed } from '../Routed';
import type { Slice } from './types';
import { Orders } from '../screens/Orders';
import { Order } from '../screens/Order';
import { Updates } from '../screens/Updates';
import { Rewards } from '../screens/Rewards';
import { Settings } from '../screens/Settings';
import { SignIn } from '../screens/SignIn';
import { Profile } from '../screens/Profile';
import { Guide } from '../screens/Guide';
import { SignDoc } from '../screens/SignDoc';
import { useGo } from '../nav';
import { setSignedOut } from '../auth-state';

const AccountOrders = () => { const go = useGo(); return createElement(Orders, { open: (n: string) => go(`/account/orders/${n}`) }); };
const AccountOrder = ({ number }: { number: string }) => createElement(Order, { number });
const AccountSettings = () => createElement(Settings, { signedOut: setSignedOut });
const AccountLogin = () => createElement(SignIn, { problem: null });

export const accountSlice: Slice = {
  routes: [
    { pattern: '/account/orders/:number', screen: 'AccountOrder' },
    { pattern: '/account/orders', screen: 'AccountOrders' },
    { pattern: '/account/updates', screen: 'Updates' },
    { pattern: '/account/rewards', screen: 'Rewards' },
    { pattern: '/account/notifications', screen: 'AccountSettings' },
    { pattern: '/account/profile', screen: 'Profile' },
    { pattern: '/account/guide', screen: 'Guide' },
    { pattern: '/sign/:token', screen: 'SignDoc' },
    { pattern: '/account/login', screen: 'AccountLogin' }
  ],
  screens: { AccountOrders, AccountOrder, Updates, Rewards, AccountSettings, AccountLogin, Profile, Guide, SignDoc },
  portals: [{
    id: 'account', label: 'Account', role: 'customer',
    tabs: [
      { id: 'orders', label: 'Orders', render: () => createElement(Routed, { address: '/account/orders' }) },
      { id: 'updates', label: 'Updates', render: () => createElement(Routed, { address: '/account/updates' }) },
      { id: 'rewards', label: 'Rewards', render: () => createElement(Routed, { address: '/account/rewards' }) },
      { id: 'profile', label: 'Profile', render: () => createElement(Routed, { address: '/account/profile' }) },
      { id: 'settings', label: 'Settings', render: () => createElement(Routed, { address: '/account/notifications' }) }
    ]
  }]
};
