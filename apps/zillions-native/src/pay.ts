import { initialize, presentEntirePaymentFlow } from 'airwallex-payment-react-native';
import type { CardSession } from './shop-api';

// Card payment through Airwallex's own native sheet (card, Apple Pay and Google Pay when the account has them on): the
// card number is typed into the provider's fields and never reaches this app or our server. We pass only the payment's id and
// its client secret, which the server made. After the sheet says yes, the server reads the payment again from Airwallex
// before it marks the order paid (POST /shop/order/settle): the phone's word is never taken.
let started: string | null = null;
export async function payByCard(s: CardSession): Promise<{ status: 'success' | 'inProgress' | 'cancelled' } | { status: 'error'; message: string }> {
  try {
    const env = s.env === 'demo' ? 'demo' : 'production';
    if (started !== env) { initialize(env, false); started = env; }
    const r = await presentEntirePaymentFlow({ type: 'OneOff', paymentIntentId: s.intent_id, clientSecret: s.client_secret, currency: s.currency, countryCode: s.country_code, amount: s.amount_cents / 100, isBillingRequired: false }, { layout: 'tab' });
    return { status: r.status };
  } catch (e) {
    return { status: 'error', message: e instanceof Error && e.message ? e.message : 'The card was not accepted. Try another card.' };
  }
}
