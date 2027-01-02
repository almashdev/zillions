import 'server-only';
import { payLinkFacts, payLinkNow, payLinkTrouble, settlePayLink, type FakePayments, type PaymentsAdapter } from '@almash/kit/payments';
import { planDay } from '@almash/kit/plans';
import { planCharge, planPaid, renewDue, startPlanPurchase } from '@almash/kit/plans/run';
import { subscriptions } from '@/integrations/subscriptions';
import { domainEventFromFacts } from '@/integrations/subscriptions/core';
import { airwallexOnly, cardRefused } from './airwallex';
import { viewKey } from './view-as';
import { call, callNamed, clearCache, dbMessage } from './db';
import { env } from './env';
import { payDb, payments } from './fulfilment';
import { allowed } from './session';

// Free and Pro for the stores of print shops (REQ-039, almash REQ-115). The database decides who may buy, that a store never has
// two plans, and what a payment was for (0110); the kit carries the money. Cards are Airwallex or, outside production, the test
// adapter; with neither, plans still end and nothing is sold.
export const planAdapter = (): PaymentsAdapter | null => airwallexOnly() ?? (env.paymentsFake ? payments() : null);
/** Money for a plan that was over by then: app.plan_settle has told Finance. */
export const RETURNED = 'We received your payment, but this plan was already over or paid. Our team has been told and gives the money back.';
export const CARDS_OFF = 'Card payments are not open yet. Write to us if you need your own web address now.';

interface Context { tenant_id: string; shop: string; email: string; old_plan: boolean; sub_id: string | null; status: string | null }
export type PlanAnswer = { ok: boolean; message: string; /** the pay page to open, on this site */ path?: string };
const no = (message: string): PlanAnswer => ({ ok: false, message });

/** The shop owner's one door to the plan. `what`: choose, pay (an overdue month with another card), cancel, resume. */
export async function shopPlanDo(me: string, what: string): Promise<PlanAnswer> {
  if (!(await allowed('shop_plan', 10))) return no('Too many tries. Wait a minute and try again.');
  try {
    if (what === 'choose' || what === 'pay') {
      const a = planAdapter();
      if (!a) return no(CARDS_OFF);
      const c = await call<Context>('store_domain_context', me, { for: what });
      const r = await startPlanPurchase(a, payDb, { subject: c.tenant_id, plan: 'pro', party: { id: c.tenant_id, email: c.email, name: c.shop }, brand: 'Zillions' });
      if (r.paid) { clearCache('tenant_map'); return { ok: true, message: 'Your payment is in and Pro is on.' }; }
      return { ok: true, message: 'Opening the payment page.', path: `/pay/${r.token}` };
    }
    const c = await call<Context>('store_domain_context', me, { for: what });
    if (what === 'resume') {
      const r = await callNamed<{ period_end: string }>('plan_resume', { p_subject: c.tenant_id });
      return { ok: true, message: `Pro stays on. The next payment day is ${planDay(r.period_end)}.` };
    }
    if (c.old_plan) {
      // a plan of the first version (0038): stopped where it is billed, and the database hears it from us and from the provider
      const subs = subscriptions();
      if (!subs) return no('We stop this plan for you by hand. Write to us today and nothing more is taken.');
      const f = await subs.cancel(c.sub_id!, c.status === 'active');
      await call('store_domain_event', domainEventFromFacts(f, c.tenant_id, f.status === 'canceled'));
      clearCache('tenant_map');
      return { ok: true, message: 'Stopped. Nothing more is charged.' };
    }
    const r = await callNamed<{ status: string; period_end: string | null }>('plan_cancel', { p_subject: c.tenant_id });
    clearCache('tenant_map');
    return { ok: true, message: r.status === 'ended' ? 'Stopped. Your store is at its free address.' : `Stopped. Your own domain stays on until ${planDay(r.period_end)}.` };
  } catch (e) { return no(dbMessage(e)); }
}

// ---------------------------------------------------------------- the pay page (/pay/[token])
export interface PayLink { status: 'open' | 'paid' | 'returned' | 'closed' | 'checking' | 'off'; title: string; amountCents: number; checkoutToken: string | null; fake: boolean }
/** The pay page of a link, or null for a link that was never made. A payment that went through while nobody was looking is settled here. */
export async function payLink(token: string): Promise<PayLink | null> {
  const f = await payLinkFacts(payDb, token);
  if (!f) return null;
  const base = { title: f.reason ?? 'Payment', amountCents: f.amount_cents, checkoutToken: null, fake: false };
  if (f.status === 'paid') return { ...base, status: await planPaid(payDb, f.reference) ? 'paid' : 'returned' };
  if (f.status !== 'open' || !f.intent_id) return { ...base, status: 'closed' };
  const a = planAdapter();
  if (!a || await viewKey()) return { ...base, status: 'off' };   // an Admin who views the account opens and settles no payment
  // a card form lasts about 50 minutes: one that is over is opened again, and one that was paid is settled now
  let moved = false, took: Awaited<ReturnType<typeof settlePay>> | null = null;
  const now = await payLinkNow(a, payDb, token, f, async () => { moved = true; took = await settlePay(token); });
  const r = took as { ok: boolean; message?: string } | null;
  if (r?.ok) return { ...base, status: 'paid' };
  if (r?.message === RETURNED) return { ...base, status: 'returned' };
  if (now.facts.status !== 'open' || now.checking) return { ...base, status: moved ? 'checking' : 'closed' };
  return { ...base, status: 'open', checkoutToken: now.intent?.clientSecret ?? null, fake: a.mode === 'fake' };
}
/** The browser says that the card window did not open: staff get one alert and one To do for the plan's payment. */
export const payTrouble = (token: string, what: string): Promise<boolean> => payLinkTrouble(payDb, token, what, cardRefused);
/** After the card window said yes: the payment is read from the processor again and settled; the browser's word is never taken. */
export async function settlePay(token: string): Promise<{ ok: boolean; message?: string }> {
  const a = planAdapter(), f = a && await payLinkFacts(payDb, token);
  if (!a || !f) return { ok: false, message: 'This payment link was not found.' };
  return settle(a, { id: f.id, kind: f.kind, intent_id: f.intent_id, reference: f.reference });
}
async function settle(a: PaymentsAdapter, f: Parameters<typeof settlePayLink>[2] & { reference: string }): Promise<{ ok: boolean; message?: string }> {
  const r = await settlePayLink(a, payDb, f);
  if (!r.ok && !['expired', 'canceled'].includes(r.reason)) return { ok: false, message: r.message };
  // asked also when the link closed in the same second: a payment the bank took is on record and pays the month or goes back
  const on = await planPaid(payDb, f.reference);
  clearCache('tenant_map');
  if (!on && !r.ok) return { ok: false, message: r.message };
  return on ? { ok: true } : { ok: false, message: RETURNED };
}
/** The webhook's side of the same: a payment that carries a pay link's id. Null: it is not one of ours. */
export async function settlePayIntent(a: PaymentsAdapter, i: { id: string; metadata: Record<string, string> }): Promise<Record<string, unknown> | null> {
  const id = i.metadata.payment_request_id;
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const r = await settle(a, { id, kind: 'charge', intent_id: i.id, reference: i.metadata.reference ?? '' });
  return { ok: true, applied: r.ok, plan: true };
}
/** The test adapter's card form (PAYMENTS_FAKE, never in production). */
export async function testPay(token: string, good: boolean): Promise<{ ok: boolean; message?: string }> {
  const a = planAdapter(), f = a?.mode === 'fake' && await payLinkFacts(payDb, token);
  if (!a || !f || !f.intent_id) return { ok: false, message: 'This payment link was not found.' };
  await (a as FakePayments).confirm(f.intent_id, { number: good ? '4242424242424242' : '4000000000000002' });
  return settlePay(token);
}

/** The tick: lost answers, plans that end, the reminder, and with cards on the renewals. */
export async function runPlans() {
  const a = planAdapter(), r = await renewDue(payDb, { charge: a ? planCharge(a, payDb) : null });
  if (r.ended || r.settled || r.paid) clearCache('tenant_map');
  return r;
}
