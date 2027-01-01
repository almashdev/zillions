import { cad } from '@/features/orders/OrderSummary';

/** A charge to a print shop or a payment of its Pro plan (app.shop_charges_of). */
export interface ShopCharge { id: string; kind: 'charge' | 'plan'; number: string; what: string; amount_cents: number; left_cents: number; status: 'open' | 'paid' | 'void'; at: string; paid_at: string | null; why: string | null; waits: boolean }
export const CHARGE_STATUS: Record<ShopCharge['status'], string> = { open: 'Open', paid: 'Paid', void: 'Void' };
export const CHARGES = { title: 'Charges and plan payments', none: 'No charges. Nothing to pay.', how: 'An open charge comes off your next payout by itself.' };
/** One line under the number: what is left, when it was paid, or why it is void. */
export const chargeWords = (c: ShopCharge, day: (at: string) => string): string => c.status === 'void' ? `Void${c.why ? `: ${c.why}` : ', nothing to pay'}` : c.status === 'paid' ? `Paid${c.paid_at ? ` ${day(c.paid_at)}` : ''}`
  : c.waits ? 'Waits for its evidence. The shop does not see it yet.' : c.left_cents < c.amount_cents ? `${cad(c.left_cents)} of ${cad(c.amount_cents)} is open` : 'Open';
