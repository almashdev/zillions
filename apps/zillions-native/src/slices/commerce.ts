import type { Slice } from './types';
import { Cart } from '../screens/Cart';
import { Careers } from '../screens/Careers';
import { Catalog } from '../screens/Catalog';
import { Chat } from '../screens/Chat';
import { Checkout } from '../screens/Checkout';
import { Contact } from '../screens/Contact';
import { GiftCard, GiftCards } from '../screens/GiftCards';
import { NotifyByLink } from '../screens/NotifyByLink';
import { OrderByLink } from '../screens/OrderByLink';
import { Partner } from '../screens/Partner';
import { Product } from '../screens/Product';
import { Invoice } from '../screens/Invoice';
import { PurchaseOrder } from '../screens/PurchaseOrder';
import { Quote } from '../screens/Quote';
import { QuoteView } from '../screens/QuoteView';
import { Review } from '../screens/Review';
import { SharedCart } from '../screens/SharedCart';
import { MySize } from '../screens/MySize';
import { SizeManage } from '../screens/SizeManage';
import { TestPay } from '../screens/TestPay';
import { Unsubscribe } from '../screens/Unsubscribe';

// The shop: catalogue, the design tool, cart, checkout, quotes, contact, careers and every private link page (order,
// quote, purchase order, partner, review, notifications, unsubscribe). /custom*, /bundles open in the reader.
// /checkout/test-pay comes before /checkout so the first match wins.
export const commerceSlice: Slice = {
  routes: [
    { pattern: '/catalog', screen: 'Catalog' },
    { pattern: '/product/:id', screen: 'Product' },
    { pattern: '/cart/shared/:token', screen: 'SharedCart' },
    { pattern: '/sizes/manage/:token', screen: 'SizeManage' },
    { pattern: '/sizes/:token', screen: 'MySize' },
    { pattern: '/cart', screen: 'Cart' },
    { pattern: '/checkout/test-pay', screen: 'TestPay' },
    { pattern: '/checkout', screen: 'Checkout' },
    { pattern: '/quote', screen: 'Quote' },
    { pattern: '/contact', screen: 'Contact' },
    { pattern: '/chat', screen: 'Chat' },
    { pattern: '/careers', screen: 'Careers' },
    { pattern: '/unsubscribe', screen: 'Unsubscribe' },
    { pattern: '/notifications/:token', screen: 'NotifyByLink' },
    { pattern: '/gift-cards/:token', screen: 'GiftCard' },
    { pattern: '/gift-cards', screen: 'GiftCards' },
    { pattern: '/order/:token', screen: 'OrderByLink' },
    { pattern: '/q/:token', screen: 'QuoteView' },
    { pattern: '/invoice/:token', screen: 'Invoice' },
    { pattern: '/po/:token', screen: 'PurchaseOrder' },
    { pattern: '/partner/:token', screen: 'Partner' },
    { pattern: '/review/:token', screen: 'Review' }
  ],
  screens: { Catalog, Product, Cart, Checkout, TestPay, Quote, Contact, Chat, Careers, Unsubscribe, NotifyByLink, OrderByLink, QuoteView, Invoice, PurchaseOrder, Partner, Review, SharedCart, MySize, SizeManage, GiftCard, GiftCards }
};
