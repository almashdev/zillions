import { planDay, planMoney, type PlanData, type PlanWords } from '@almash/kit/plans';

// Free and Pro for a print shop's store (REQ-039). Only what the code gives today: Pro is the own web address, nothing else. One
// set of words and rules for the site's Your store page. The app names the plan and sells none.
export const PLAN_WORDS: PlanWords = {
  features: { own_domain: 'Your store on your own web address, with its security certificate' },
  limits: {},
  free: ['A store at a zillions.ink address', 'Your name, logo, colours and prices', 'Our catalogue, designer, checkout and proofs']
};

/** What the store page reads about a store (app.store_json, 0110). */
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

/** The plan's name, for the app: no price, no offer. */
export function planName(s: PlanStore): string {
  const d = shopPlan(s, false).data;
  return d.plans.find((x) => x.key === d.current)?.name ?? 'Free';
}

/** A guide as the app shows it: the steps that price or pay a plan become one line that says where plans are managed
 *  (App Store guideline 3.1.3, Play payments policy). The website shows the guide as written. */
export function appGuideBody(md: string): string {
  return md.replace('**Charges and plan payments**', '**Charges**').replace(', and your Pro plan payments', '').split('\n').flatMap((l) => {
    const step = /^(\d+\. )\*\*Your plan\*\*/.exec(l);
    return step ? [`${step[1]}Plans are managed on your account page on the website.`] : /^\d+\. Pro /.test(l) ? [] : [l];
  }).join('\n');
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
