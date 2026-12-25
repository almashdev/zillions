import type { QuickAction } from '@almash/kit/native-app/glance';
// The app icon's long-press menu, for the first of the person's roles in this list. Every path is a page of the app (quick.test.ts checks that).
const a = (id: string, title: string, symbol: string, path: string): QuickAction => ({ id, title, symbol, path });
const today = a('today', 'Today', 'sun.max.fill', '/staff'), orders = a('orders', 'Orders', 'shippingbox.fill', '/staff/orders'), leads = a('leads', 'Leads', 'person.fill', '/staff/leads'), claims = a('claims', 'Problems', 'exclamationmark.triangle', '/staff/claims'), chat = a('chat', 'Live chat', 'bubble.left.fill', '/staff/chat');
export const QUICK: ReadonlyArray<readonly [string, readonly QuickAction[]]> = [
  ['admin', [today, orders, leads, a('money', 'Money', 'chart.bar', '/staff/money')]],
  ['sales', [today, leads, a('quotes', 'Quotes', 'doc.text', '/staff/quotes'), chat]],
  ['support', [today, orders, claims, chat]],
  ['production', [today, orders, a('fulfilment', 'Fulfilment', 'printer.fill', '/staff/fulfilment'), claims]],
  ['finance', [today, a('invoices', 'Invoices', 'doc.text', '/staff/invoices'), a('payouts', 'Payouts', 'dollarsign.circle', '/staff/payouts'), a('money', 'Money', 'chart.bar', '/staff/money')]],
  ['shop', [a('jobs', 'Jobs', 'printer.fill', '/shop'), a('shop_payouts', 'Payouts', 'dollarsign.circle', '/shop/payouts'), a('store', 'My store', 'bag.fill', '/shop/store')]],
  ['customer', [a('my_orders', 'My orders', 'shippingbox.fill', '/account/orders'), a('catalog', 'Shop', 'tshirt.fill', '/catalog'), a('cart', 'Cart', 'cart.fill', '/cart'), a('updates', 'Updates', 'bell.fill', '/account/updates')]],
  ['public', [a('catalog', 'Shop', 'tshirt.fill', '/catalog'), a('quote', 'Get a quote', 'plus.circle', '/quote'), a('cart', 'Cart', 'cart.fill', '/cart')]]
];
