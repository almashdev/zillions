import type { SignWords } from '@almash/kit/sign-docs';

/** The words of Zillions for the kit's documents to sign. */
export const SIGN_WORDS: SignWords = { brand: 'Zillions', find: 'a customer, a print shop, a lead or a partner', party: { customer: 'Customer', shop: 'Print shop', lead: 'Lead', partner: 'Partner' }, timeZone: 'America/Toronto', base: '/staff/documents', api: '/api/staff/sign-doc' };
