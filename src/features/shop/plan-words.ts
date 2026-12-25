import { planAction, planDay, planLines, planMoney, planNotice, type PlanData, type PlanDo, type PlanWords } from '@almash/kit/plans';

// Free and Pro for a print shop's store (REQ-039). Only what the code gives today: Pro is the own web address, nothing else. One
// set of words and rules for the site's Your store page and the app's.
export const PLAN_WORDS: PlanWords = {
  features: { own_domain: 'Your store on your own web address, with its security certificate' },
  limits: {},
  free: ['A store at a zillions.ink address', 'Your name, logo, colours and prices', 'Our catalogue, designer, checkout and proofs']
};

/** What the store page reads about a store (app.store_json, 0106). */
export interface PlanStore { is_active: boolean; custom_domain?: string | null; domain_status: string; old_plan: boolean; plans: PlanData }
export interface ShopPlan { data: PlanData; /** why Pro cannot be chosen now, and what to do about it */ note: string | null }
/** `cards`: a card processor is switched on. With cards off nothing here offers a payment. */
export function shopPlan(s: PlanStore, cards: boolean): ShopPlan {
  const verified = !!s.custom_domain && s.domain_status === 'verified';
  const data: PlanData = { ...s.plans, on: s.plans.on && cards && verified && s.is_active && !s.old_plan, current: s.old_plan ? 'pro' : s.plans.current };
  const overdue = s.plans.subscription?.status === 'past_due';
  const note = s.old_plan ? null
    : !cards && (overdue || !s.plans.subscription) ? 'Card payments are not open yet, so there is nothing to pay here today. Write to us if you need your own web address now.'
    : s.plans.subscription ? null
    : !s.is_active ? 'Your store is switched off. Write to us to open it again.'
    : !s.custom_domain ? 'For Pro, write your own domain in the form above and save the store. You pay once we see its DNS record.'
    : !verified ? 'For Pro, add the DNS record of your domain first. You pay once we see it.' : null;
  return { data, note };
}

/** The plans as plain lines and one button each, for the app. */
export interface PlanCard { key: string; name: string; price: string; now: boolean; blurb: string; lines: Array<{ text: string; has: boolean }>; act: { do: PlanDo; label: string; ask?: string } | null }
export function planCards(p: ShopPlan, cards: boolean): { cards: PlanCard[]; notice: { tone: 'info' | 'warn'; text: string } | null; note: string | null; receipts: string[] } {
  const d = p.data, s = d.subscription, paid = d.plans.find((x) => x.key === s?.plan)?.name ?? 'Pro';
  const act = (x: PlanData['plans'][number]): PlanCard['act'] => {
    const what = planAction(d, x);
    if (!what || (what === 'pay' && !cards)) return null;
    if (what === 'choose') return { do: what, label: `Upgrade to ${x.name}` };
    if (what === 'pay') return { do: what, label: 'Pay with another card' };
    if (what === 'resume') return { do: what, label: `Keep ${x.name}` };
    return { do: what, label: `Stop ${paid}`, ask: s!.status === 'past_due' ? `${paid} stops now and nothing more is charged.` : `${paid} stays on until ${planDay(s!.period_end)}, then your store goes back to its free address.` };
  };
  return {
    notice: planNotice(d), note: p.note, receipts: d.receipts.map((r) => `${planDay(r.paid_at)}: ${planMoney(r.amount_cents, d.currency)}, ${r.number}`),
    cards: d.plans.map((x) => ({ key: x.key, name: x.name, now: x.key === d.current, blurb: x.blurb, lines: planLines(x, d.plans, PLAN_WORDS), act: act(x),
      price: x.price_cents > 0 ? `${planMoney(s?.plan === x.key && s.source === 'card' ? s.price_cents : x.price_cents, d.currency)} a ${x.period}` : `${planMoney(0, d.currency)} always` }))
  };
}

const OLD: Record<string, string> = { active: 'first plan, paid', canceling: 'first plan, stopped, on to the month end', past_due: 'first plan, payment failed, in grace' };
/** One line for staff: the plan of a store now. */
export function planState(s: Pick<PlanStore, 'old_plan' | 'plans'> & { domain_sub_status: string | null }): string {
  if (s.old_plan) return OLD[s.domain_sub_status ?? ''] ?? 'first plan';
  const x = s.plans.subscription;
  if (!x) return 'Free';
  if (x.source === 'granted') return 'Pro, included';
  if (x.status === 'past_due') return `Pro, payment failed, on until ${planDay(x.grace_until)}`;
  return `Pro at ${planMoney(x.price_cents, s.plans.currency)}, ${x.cancel_at_period_end ? 'stopped, on until' : 'renews'} ${planDay(x.period_end)}`;
}
